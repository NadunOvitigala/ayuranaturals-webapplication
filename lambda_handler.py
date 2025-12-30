import json
import uuid
from datetime import datetime
import boto3
import logging
from decimal import Decimal

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table("AyuraNaturalsPatients")


# 🔹 Convert DynamoDB Decimal to int/float
def decimal_to_native(obj):
    if isinstance(obj, list):
        return [decimal_to_native(i) for i in obj]
    if isinstance(obj, dict):
        return {k: decimal_to_native(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    return obj


def response(status, body):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
        },
        # ✅ FIX: safely serialize DynamoDB data
        "body": json.dumps(decimal_to_native(body))
    }


def lambda_handler(event, context):
    logger.info("Event: %s", event)

    method = event.get("httpMethod")
    params = event.get("queryStringParameters") or {}

    try:
        if method == "POST":
            return create_patient(event)

        if method == "GET":
            if "nic" in params:
                return search_by_nic(params["nic"])
            return list_patients()

        if method == "DELETE":
            if "nic" in params:
                return delete_by_nic(params["nic"])
            return response(400, {"message": "NIC is required"})

        return response(400, {"message": "Unsupported method"})

    except Exception as e:
        logger.error("Unhandled error", exc_info=True)
        return response(500, {"error": str(e)})


def create_patient(event):
    if not event.get("body"):
        return response(400, {"message": "Request body missing"})

    data = json.loads(event["body"])

    required = ["nic", "name", "age", "gender", "phone"]
    for field in required:
        if field not in data or not data[field]:
            return response(400, {"message": f"{field} is required"})

    item = {
        "patient_id": str(uuid.uuid4()),
        "nic": data["nic"],
        "name": data["name"],
        "age": int(data["age"]),
        "gender": data["gender"],
        "phone": data["phone"],
        "address": data.get("address", ""),
        "diagnosis": data.get("diagnosis", ""),
        "created_at": datetime.utcnow().isoformat()
    }

    table.put_item(Item=item)
    return response(201, item)


def list_patients():
    res = table.scan()
    return response(200, res.get("Items", []))


def search_by_nic(nic):
    res = table.query(
        IndexName="nic-index",
        KeyConditionExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )
    return response(200, res.get("Items", []))


def delete_by_nic(nic):
    res = table.query(
        IndexName="nic-index",
        KeyConditionExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )

    items = res.get("Items", [])
    if not items:
        return response(404, {"message": "No patient found"})

    for item in items:
        table.delete_item(Key={"patient_id": item["patient_id"]})

    return response(200, {"message": "Patient deleted"})
