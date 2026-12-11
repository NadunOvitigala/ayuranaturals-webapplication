import base64
import json
import logging
import os
import re
import uuid
from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

import boto3
from botocore.exceptions import ClientError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

REGION = "ap-south-1"
LK = ZoneInfo("Asia/Colombo")
CUSTOMERS_TABLE = os.environ["CUSTOMERS_TABLE"]
BILLS_TABLE = os.environ["BILLS_TABLE"]
FILES_BUCKET = os.environ["FILES_BUCKET"]
MAX_FILE_BYTES = 4 * 1024 * 1024
ALLOWED_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
}

dynamodb = boto3.resource("dynamodb")
s3 = boto3.client("s3", region_name=REGION)

CORS_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
}


def now_lk():
    return datetime.now(LK).replace(microsecond=0)


def json_default(value):
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    raise TypeError


def response(status, body):
    return {
        "statusCode": status,
        "headers": CORS_HEADERS,
        "body": json.dumps(body, default=json_default),
    }


def to_dynamo(value):
    if isinstance(value, float):
        return Decimal(str(round(value, 2)))
    if isinstance(value, int) and not isinstance(value, bool):
        return Decimal(value)
    if isinstance(value, list):
        return [to_dynamo(item) for item in value]
    if isinstance(value, dict):
        return {key: to_dynamo(item) for key, item in value.items() if item is not None and item != ""}
    return value


def parse_body(event):
    raw = event.get("body")
    if not raw:
        return {}
    if event.get("isBase64Encoded") and isinstance(raw, str):
        raw = base64.b64decode(raw).decode("utf-8")
    try:
        body = json.loads(raw) if isinstance(raw, str) else raw
    except json.JSONDecodeError:
        return None
    if isinstance(body, dict) and "body" in body and isinstance(body.get("body"), (str, dict)):
        inner = body["body"]
        body = json.loads(inner) if isinstance(inner, str) else inner
    return body if isinstance(body, dict) else {}


def request_path(event):
    proxy = (event.get("pathParameters") or {}).get("proxy")
    if proxy:
        path = "/" + str(proxy).lstrip("/")
    else:
        path = event.get("path") or "/"
    stage = (event.get("requestContext") or {}).get("stage")
    prefix = f"/{stage}/" if stage else ""
    if prefix and path.startswith(prefix):
        path = path[len(prefix) - 1 :]
    path = "/" + path.strip("/")
    return "/" if path == "/" else path.rstrip("/")


def scan_all(table):
    items = []
    kwargs = {}
    while True:
        result = table.scan(**kwargs)
        items.extend(result.get("Items") or [])
        last = result.get("LastEvaluatedKey")
        if not last:
            return items
        kwargs["ExclusiveStartKey"] = last


def customers():
    return dynamodb.Table(CUSTOMERS_TABLE)


def bills():
    return dynamodb.Table(BILLS_TABLE)


def clean_text(value, limit=500):
    return str(value or "").strip()[:limit]


def digits(value):
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def customer_from_body(body, existing=None):
    full_name = clean_text(body.get("fullName"), 120)
    phone = clean_text(body.get("phoneNumber"), 30)
    if len(full_name) < 2:
        return None, "Enter the customer's name."
    if len(digits(phone)) < 9:
        return None, "Enter a phone number with at least 9 digits."
    email = clean_text(body.get("email"), 120)
    if email and "@" not in email:
        return None, "Enter a valid email address, or leave it blank."

    age_raw = body.get("age")
    age = None
    if age_raw not in (None, ""):
        try:
            age = int(age_raw)
        except (TypeError, ValueError):
            return None, "Age must be a number."
        if age < 0 or age > 120:
            return None, "Age must be between 0 and 120."

    nic = clean_text(body.get("nic"), 20)
    duplicate = find_nic(nic, exclude_id=(existing or {}).get("customerId"))
    if duplicate:
        return None, "A customer with this NIC already exists."

    item = {
        "fullName": full_name,
        "nic": nic,
        "gender": clean_text(body.get("gender"), 20),
        "phoneNumber": phone,
        "email": email,
        "address": clean_text(body.get("address"), 300),
        "notes": clean_text(body.get("notes"), 2000),
    }
    if age is not None:
        item["age"] = age
    return item, None


CODE_START = 1001


def code_number(value):
    number = digits(value)
    if not number:
        return 0
    try:
        return int(number)
    except ValueError:
        return 0


def format_customer_code(number):
    return f"AN-{number}"


def next_customer_code(items):
    highest = CODE_START - 1
    for item in items:
        highest = max(highest, code_number(item.get("customerCode")))
    return format_customer_code(highest + 1)


def assign_missing_codes(items):
    missing = [item for item in items if not str(item.get("customerCode") or "").strip()]
    if not missing:
        return items
    missing.sort(key=lambda item: item.get("createdAt") or "")
    number = CODE_START - 1
    for item in items:
        number = max(number, code_number(item.get("customerCode")))
    for item in missing:
        number += 1
        item["customerCode"] = format_customer_code(number)
        customers().put_item(Item=to_dynamo(item))
    return items


def find_nic(nic, exclude_id=None):
    needle = nic.strip().lower()
    if not needle:
        return None
    for item in scan_all(customers()):
        if exclude_id and item.get("customerId") == exclude_id:
            continue
        if str(item.get("nic") or "").strip().lower() == needle:
            return item
    return None


def list_customers(_event, _body):
    items = assign_missing_codes(scan_all(customers()))
    items.sort(key=lambda item: item.get("createdAt") or "", reverse=True)
    return response(200, {"customers": items})


def get_or_list(event, _body):
    customer_id = ((event.get("queryStringParameters") or {}).get("customerId") or "").strip()
    if not customer_id:
        return list_customers(event, _body)
    item = customers().get_item(Key={"customerId": customer_id}).get("Item")
    if not item:
        return response(404, {"message": "Customer not found"})
    if not str(item.get("customerCode") or "").strip():
        assign_missing_codes(scan_all(customers()))
        item = customers().get_item(Key={"customerId": customer_id}).get("Item")
    return response(200, {"customer": item})


def create_customer(_event, body):
    item, error = customer_from_body(body)
    if error:
        return response(400, {"message": error})
    stamp = now_lk()
    existing_items = assign_missing_codes(scan_all(customers()))
    item["customerId"] = str(uuid.uuid4())
    item["customerCode"] = next_customer_code(existing_items)
    item["addedDate"] = stamp.strftime("%Y-%m-%d")
    item["createdAt"] = stamp.isoformat()
    item["updatedAt"] = stamp.isoformat()
    customers().put_item(Item=to_dynamo(item))
    return response(201, {"customer": item})


def update_customer(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    existing = customers().get_item(Key={"customerId": customer_id}).get("Item")
    if not existing:
        return response(404, {"message": "Customer not found"})
    item, error = customer_from_body(body, existing)
    if error:
        return response(400, {"message": error})
    item["customerId"] = customer_id
    item["customerCode"] = existing.get("customerCode") or next_customer_code(scan_all(customers()))
    item["addedDate"] = existing.get("addedDate") or now_lk().strftime("%Y-%m-%d")
    item["createdAt"] = existing.get("createdAt") or now_lk().isoformat()
    item["updatedAt"] = now_lk().isoformat()
    customers().put_item(Item=to_dynamo(item))
    return response(200, {"customer": item})


def search_customers(_event, body):
    query = clean_text(body.get("query"), 80).lower()
    query_digits = digits(query)
    if not query:
        return list_customers(_event, body)
    matches = []
    for item in assign_missing_codes(scan_all(customers())):
        haystack = " ".join(
            [
                str(item.get("customerCode") or ""),
                str(item.get("fullName") or ""),
                str(item.get("phoneNumber") or ""),
                str(item.get("email") or ""),
                str(item.get("nic") or ""),
                str(item.get("address") or ""),
            ]
        ).lower()
        phone_digits = digits(item.get("phoneNumber"))
        if query in haystack or (query_digits and query_digits in phone_digits):
            matches.append(item)
    matches.sort(key=lambda item: item.get("createdAt") or "", reverse=True)
    return response(200, {"customers": matches})


def delete_prefix(customer_id):
    token = None
    keys = []
    while True:
        kwargs = {"Bucket": FILES_BUCKET, "Prefix": f"{customer_id}/"}
        if token:
            kwargs["ContinuationToken"] = token
        listed = s3.list_objects_v2(**kwargs)
        keys.extend(obj["Key"] for obj in listed.get("Contents") or [])
        if not listed.get("IsTruncated"):
            break
        token = listed.get("NextContinuationToken")
    for start in range(0, len(keys), 1000):
        chunk = keys[start : start + 1000]
        if chunk:
            s3.delete_objects(Bucket=FILES_BUCKET, Delete={"Objects": [{"Key": key} for key in chunk]})


def delete_customer(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    customers().delete_item(Key={"customerId": customer_id})
    bills().delete_item(Key={"customerId": customer_id})
    delete_prefix(customer_id)
    return response(200, {"message": "Customer deleted"})


def money(value):
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except Exception:
        return None


def save_bill(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    if not customers().get_item(Key={"customerId": customer_id}).get("Item"):
        return response(404, {"message": "Customer not found"})

    visits = []
    for visit in body.get("visits") or []:
        visit_date = clean_text(visit.get("visitDate"), 10)
        items = []
        for item in visit.get("items") or []:
            description = clean_text(item.get("description"), 200)
            if not description:
                continue
            quantity = money(item.get("quantity"))
            unit_price = money(item.get("unitPrice"))
            if quantity is None or quantity <= 0:
                return response(400, {"message": "Quantity must be greater than zero."})
            if unit_price is None or unit_price < 0:
                return response(400, {"message": "Enter a price for every charge."})
            total = (quantity * unit_price).quantize(Decimal("0.01"))
            items.append(
                {
                    "itemId": clean_text(item.get("itemId"), 80) or str(uuid.uuid4()),
                    "description": description,
                    "quantity": quantity,
                    "unitPrice": unit_price,
                    "total": total,
                }
            )
        if items:
            visits.append({"visitDate": visit_date or now_lk().strftime("%Y-%m-%d"), "items": items})

    payments = []
    for payment in body.get("payments") or []:
        amount = money(payment.get("amount"))
        if amount is None or amount <= 0:
            return response(400, {"message": "Each payment needs an amount greater than zero."})
        payment_type = clean_text(payment.get("type"), 20).lower() or "cash"
        if payment_type not in {"cash", "card", "bank", "advance"}:
            payment_type = "cash"
        payments.append(
            {
                "paymentId": clean_text(payment.get("paymentId"), 80) or str(uuid.uuid4()),
                "paymentDate": clean_text(payment.get("paymentDate"), 10) or now_lk().strftime("%Y-%m-%d"),
                "amount": amount,
                "type": payment_type,
                "note": clean_text(payment.get("note"), 200),
            }
        )

    existing = bills().get_item(Key={"customerId": customer_id}).get("Item") or {}
    invoice_no = clean_text(body.get("invoiceNo") or existing.get("invoiceNo"), 40)
    if not invoice_no:
        invoice_no = f"AN-{now_lk().strftime('%Y%m%d')}-{customer_id[-4:].upper()}"

    record = {
        "customerId": customer_id,
        "invoiceNo": invoice_no,
        "visits": visits,
        "payments": payments,
        "updatedAt": now_lk().isoformat(),
    }
    bills().put_item(Item=to_dynamo(record))
    return response(200, {"bill": record})


def list_bills(_event, body):
    if body.get("all") or body.get("listAll"):
        items = scan_all(bills())
        return response(200, {"bills": items, "count": len(items)})
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    item = bills().get_item(Key={"customerId": customer_id}).get("Item")
    return response(200, {"bill": item})


def delete_bill(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    bills().delete_item(Key={"customerId": customer_id})
    return response(200, {"message": "Bill deleted"})


def safe_filename(name):
    base = os.path.basename(str(name or "document"))
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip(".-")
    return (cleaned or "document")[:80]


def upload_file(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    if not customers().get_item(Key={"customerId": customer_id}).get("Item"):
        return response(404, {"message": "Customer not found"})
    content_type = clean_text(body.get("contentType"), 80).lower() or "application/octet-stream"
    if content_type not in ALLOWED_TYPES:
        return response(400, {"message": "Upload a PDF or an image (JPG, PNG, WEBP)."})
    content = body.get("content") or ""
    if isinstance(content, str) and content.startswith("data:"):
        content = content.split(",", 1)[-1]
    try:
        blob = base64.b64decode(content, validate=False)
    except Exception:
        return response(400, {"message": "Could not read that file."})
    if not blob:
        return response(400, {"message": "The file is empty."})
    if len(blob) > MAX_FILE_BYTES:
        return response(400, {"message": "File is too large. Maximum size is 4 MB."})

    file_name = safe_filename(body.get("fileName"))
    key = f"{customer_id}/{uuid.uuid4().hex}-{file_name}"
    s3.put_object(
        Bucket=FILES_BUCKET,
        Key=key,
        Body=blob,
        ContentType=content_type,
        ContentDisposition=f'inline; filename="{file_name}"',
    )
    return response(201, {"file": file_record(key, file_name, content_type, len(blob))})


def file_record(key, file_name, content_type, size):
    url = s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": FILES_BUCKET, "Key": key},
        ExpiresIn=3600,
    )
    return {
        "fileKey": key,
        "fileName": file_name,
        "contentType": content_type,
        "size": size,
        "url": url,
        "uploadedAt": now_lk().strftime("%Y-%m-%d"),
    }


def list_files(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    if not customer_id:
        return response(400, {"message": "Customer id is required."})
    token = None
    files = []
    prefix = f"{customer_id}/"
    while True:
        kwargs = {"Bucket": FILES_BUCKET, "Prefix": prefix}
        if token:
            kwargs["ContinuationToken"] = token
        listed = s3.list_objects_v2(**kwargs)
        for obj in listed.get("Contents") or []:
            name = obj["Key"].split("/", 1)[-1]
            display = name.split("-", 1)[-1] if "-" in name else name
            files.append(file_record(obj["Key"], display, "", obj.get("Size") or 0))
        if not listed.get("IsTruncated"):
            break
        token = listed.get("NextContinuationToken")
    files.sort(key=lambda item: item["fileKey"], reverse=True)
    return response(200, {"files": files})


def delete_file(_event, body):
    customer_id = clean_text(body.get("customerId"), 80)
    file_key = str(body.get("fileKey") or "")
    if not customer_id or not file_key.startswith(f"{customer_id}/") or ".." in file_key:
        return response(400, {"message": "A valid file is required."})
    s3.delete_object(Bucket=FILES_BUCKET, Key=file_key)
    return response(200, {"message": "File deleted"})


ROUTES = {
    ("GET", "/customer"): get_or_list,
    ("POST", "/customer"): create_customer,
    ("PATCH", "/customer"): update_customer,
    ("POST", "/customer/search"): search_customers,
    ("POST", "/customer/delete"): delete_customer,
    ("POST", "/bill"): save_bill,
    ("POST", "/bill/list"): list_bills,
    ("POST", "/bill/delete"): delete_bill,
    ("POST", "/file/upload"): upload_file,
    ("POST", "/file/list"): list_files,
    ("POST", "/file/delete"): delete_file,
}


def lambda_handler(event, _context):
    method = (event.get("httpMethod") or "").upper()
    path = request_path(event)
    logger.info("request %s %s", method, path)
    if method == "OPTIONS":
        return response(200, {"ok": True})
    handler = ROUTES.get((method, path))
    if not handler:
        return response(404, {"message": "Not found"})
    body = parse_body(event)
    if body is None:
        return response(400, {"message": "Request body must be JSON."})
    try:
        return handler(event, body)
    except ClientError:
        logger.exception("aws error")
        return response(500, {"message": "Something went wrong. Please try again."})
    except Exception:
        logger.exception("request failed")
        return response(500, {"message": "Something went wrong. Please try again."})
