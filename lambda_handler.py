import json
import uuid
from datetime import datetime
import boto3
from decimal import Decimal

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table("AyuraNaturalsPatients")

def decimal_to_native(obj):
    if isinstance(obj, list):
        return [decimal_to_native(i) for i in obj]
    if isinstance(obj, dict):
        return {k: decimal_to_native(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    return obj

def response(code, body):
    return {
        "statusCode": code,
        "headers": {
            "Access-Control-Allow-Origin": "*",
            "Content-Type": "application/json"
        },
        "body": json.dumps(decimal_to_native(body))
    }

def lambda_handler(event, context):
    method = event["httpMethod"]
    params = event.get("queryStringParameters") or {}

    if method == "POST":
        return create(event)
    if method == "PUT":
        return update(event)
    if method == "GET":
        if "nic" in params:
            return search(params["nic"])
        return list_all()
    if method == "DELETE":
        return delete(params.get("nic"))

    return response(400, {"message": "Invalid request"})

def create(event):
    d = json.loads(event["body"])
    item = {
        "patient_id": str(uuid.uuid4()),
        "nic": d["nic"],
        "name": d["name"],
        "age": int(d["age"]),
        "gender": d["gender"],
        "phone": d["phone"],
        "address": d.get("address",""),
        "diagnosis": d.get("diagnosis",""),
        "treatment": d.get("treatment",""),
        "drug": d.get("drug",""),
        "created_at": datetime.utcnow().isoformat()
    }
    table.put_item(Item=item)
    return response(201, item)

def list_all():
    return response(200, table.scan()["Items"])

def search(nic):
    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )
    return response(200, res["Items"])

def update(event):
    d = json.loads(event["body"])
    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": d["nic"]}
    )
    if not res["Items"]:
        return response(404, {"message": "Not found"})

    pid = res["Items"][0]["patient_id"]

    table.update_item(
        Key={"patient_id": pid},
        UpdateExpression="""
        SET #n=:name, age=:age, gender=:gender, phone=:phone,
            address=:address, diagnosis=:diagnosis,
            treatment=:treatment, drug=:drug
        """,
        ExpressionAttributeNames={"#n":"name"},
        ExpressionAttributeValues={
            ":name": d["name"],
            ":age": int(d["age"]),
            ":gender": d["gender"],
            ":phone": d["phone"],
            ":address": d.get("address",""),
            ":diagnosis": d.get("diagnosis",""),
            ":treatment": d.get("treatment",""),
            ":drug": d.get("drug","")
        }
    )
    return response(200, {"message":"Updated"})

def delete(nic):
    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )
    if not res["Items"]:
        return response(404, {"message":"Not found"})

    table.delete_item(Key={"patient_id": res["Items"][0]["patient_id"]})
    return response(200, {"message":"Deleted"})
