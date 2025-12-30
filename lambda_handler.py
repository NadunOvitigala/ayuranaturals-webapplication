import json
import uuid
from datetime import datetime
import boto3
from decimal import Decimal

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table("AyuraNaturalsPatients")

# ---------------- DECIMAL FIX ----------------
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
            "Access-Control-Allow-Origin": "*",
            "Content-Type": "application/json"
        },
        "body": json.dumps(decimal_to_native(body))
    }

# ---------------- MAIN HANDLER ----------------
def lambda_handler(event, context):
    method = event["httpMethod"]
    params = event.get("queryStringParameters") or {}

    try:
        if method == "POST":
            return create_patient(event)

        if method == "PUT":
            return update_patient(event)

        if method == "GET":
            if "nic" in params:
                return search_by_nic(params["nic"])
            return list_patients()

        if method == "DELETE":
            if "nic" not in params:
                return response(400, {"message": "NIC is required"})
            return delete_by_nic(params["nic"])

        return response(400, {"message": "Invalid request"})

    except Exception as e:
        return response(500, {"error": str(e)})

# ---------------- CREATE ----------------
def create_patient(event):
    data = json.loads(event["body"])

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

# ---------------- LIST ALL ----------------
def list_patients():
    res = table.scan()
    return response(200, res.get("Items", []))

# ---------------- SEARCH BY NIC ----------------
def search_by_nic(nic):
    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )
    return response(200, res.get("Items", []))

# ---------------- UPDATE ----------------
def update_patient(event):
    data = json.loads(event["body"])

    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": data["nic"]}
    )

    if not res["Items"]:
        return response(404, {"message": "Patient not found"})

    patient_id = res["Items"][0]["patient_id"]

    table.update_item(
        Key={"patient_id": patient_id},
        UpdateExpression="""
            SET #n=:name,
                age=:age,
                gender=:gender,
                phone=:phone,
                address=:address,
                diagnosis=:diagnosis
        """,
        ExpressionAttributeNames={
            "#n": "name"
        },
        ExpressionAttributeValues={
            ":name": data["name"],
            ":age": int(data["age"]),
            ":gender": data["gender"],
            ":phone": data["phone"],
            ":address": data.get("address", ""),
            ":diagnosis": data.get("diagnosis", "")
        }
    )

    return response(200, {"message": "Patient updated successfully"})

# ---------------- DELETE ----------------
def delete_by_nic(nic):
    res = table.scan(
        FilterExpression="nic = :n",
        ExpressionAttributeValues={":n": nic}
    )

    if not res["Items"]:
        return response(404, {"message": "Patient not found"})

    table.delete_item(
        Key={"patient_id": res["Items"][0]["patient_id"]}
    )

    return response(200, {"message": "Patient deleted successfully"})
