"""Create Ayura Naturals portal resources in ap-south-1.

This script only creates or updates resources named for this portal.
It does not change Smile HUB, the public ayuranaturals site, or other apps.
"""

import io
import json
import os
import sys
import time
import zipfile
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

REGION = "ap-south-1"
ACCOUNT_ID = "363018627930"
ROOT = Path(__file__).resolve().parents[1]

CUSTOMERS_TABLE = "AyuraNaturalsCustomers"
BILLS_TABLE = "AyuraNaturalsBills"
WEB_BUCKET = f"ayuranaturals-portal-web-{ACCOUNT_ID}"
FILES_BUCKET = f"ayuranaturals-portal-files-{ACCOUNT_ID}"
POOL_NAME = "ayuranaturals-portal"
CLIENT_NAME = "ayuranaturals-web"
FUNCTION_NAME = "ayuranaturals-portal-api"
ROLE_NAME = "ayuranaturals-portal-lambda"
API_NAME = "ayuranaturals-portal"
OAC_NAME = "ayuranaturals-portal-oac"
DISTRIBUTION_COMMENT = "ayuranaturals-portal"
ADMIN_EMAIL = "nadunovitigala@gmail.com"

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".map": "application/json",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
}


def client(name):
    return boto3.client(name, region_name=REGION)


def ensure_table(dynamodb, name):
    try:
        dynamodb.describe_table(TableName=name)
        print(f"table exists: {name}")
    except ClientError as error:
        if error.response["Error"]["Code"] != "ResourceNotFoundException":
            raise
        dynamodb.create_table(
            TableName=name,
            AttributeDefinitions=[{"AttributeName": "customerId", "AttributeType": "S"}],
            KeySchema=[{"AttributeName": "customerId", "KeyType": "HASH"}],
            BillingMode="PAY_PER_REQUEST",
        )
        print(f"creating table: {name}")
    dynamodb.get_waiter("table_exists").wait(TableName=name)


def ensure_bucket(s3, name):
    try:
        s3.head_bucket(Bucket=name)
        print(f"bucket exists: {name}")
    except ClientError as error:
        code = error.response["Error"].get("Code", "")
        if code not in {"404", "NoSuchBucket", "NotFound"}:
            raise
        s3.create_bucket(Bucket=name, CreateBucketConfiguration={"LocationConstraint": REGION})
        print(f"created bucket: {name}")
    s3.put_public_access_block(
        Bucket=name,
        PublicAccessBlockConfiguration={
            "BlockPublicAcls": True,
            "IgnorePublicAcls": True,
            "BlockPublicPolicy": True,
            "RestrictPublicBuckets": True,
        },
    )


def ensure_pool(cognito, password):
    token = None
    pool_id = None
    while True:
        kwargs = {"MaxResults": 60}
        if token:
            kwargs["NextToken"] = token
        page = cognito.list_user_pools(**kwargs)
        for pool in page.get("UserPools") or []:
            if pool["Name"] == POOL_NAME:
                pool_id = pool["Id"]
        token = page.get("NextToken")
        if not token:
            break
    if not pool_id:
        created = cognito.create_user_pool(
            PoolName=POOL_NAME,
            UsernameAttributes=["email"],
            AutoVerifiedAttributes=["email"],
            UsernameConfiguration={"CaseSensitive": False},
            Policies={
                "PasswordPolicy": {
                    "MinimumLength": 8,
                    "RequireUppercase": False,
                    "RequireLowercase": False,
                    "RequireNumbers": False,
                    "RequireSymbols": False,
                }
            },
            MfaConfiguration="OFF",
            AccountRecoverySetting={"RecoveryMechanisms": [{"Priority": 1, "Name": "verified_email"}]},
            AdminCreateUserConfig={"AllowAdminCreateUserOnly": True},
        )
        pool_id = created["UserPool"]["Id"]
        print(f"created user pool: {pool_id}")
    else:
        print(f"user pool exists: {pool_id}")

    clients = cognito.list_user_pool_clients(UserPoolId=pool_id, MaxResults=20).get("UserPoolClients") or []
    client_id = next((item["ClientId"] for item in clients if item["ClientName"] == CLIENT_NAME), None)
    if not client_id:
        created = cognito.create_user_pool_client(
            UserPoolId=pool_id,
            ClientName=CLIENT_NAME,
            GenerateSecret=False,
            ExplicitAuthFlows=[
                "ALLOW_USER_SRP_AUTH",
                "ALLOW_REFRESH_TOKEN_AUTH",
                "ALLOW_USER_PASSWORD_AUTH",
                "ALLOW_USER_AUTH",
            ],
            PreventUserExistenceErrors="ENABLED",
            SupportedIdentityProviders=["COGNITO"],
        )
        client_id = created["UserPoolClient"]["ClientId"]
        print(f"created app client: {client_id}")
    else:
        cognito.update_user_pool_client(
            UserPoolId=pool_id,
            ClientId=client_id,
            ClientName=CLIENT_NAME,
            ExplicitAuthFlows=[
                "ALLOW_USER_SRP_AUTH",
                "ALLOW_REFRESH_TOKEN_AUTH",
                "ALLOW_USER_PASSWORD_AUTH",
                "ALLOW_USER_AUTH",
            ],
            PreventUserExistenceErrors="ENABLED",
            SupportedIdentityProviders=["COGNITO"],
        )
        print(f"app client exists: {client_id}")

    try:
        cognito.admin_get_user(UserPoolId=pool_id, Username=ADMIN_EMAIL)
        print(f"staff user exists: {ADMIN_EMAIL}")
    except ClientError as error:
        if error.response["Error"]["Code"] != "UserNotFoundException":
            raise
        cognito.admin_create_user(
            UserPoolId=pool_id,
            Username=ADMIN_EMAIL,
            UserAttributes=[
                {"Name": "email", "Value": ADMIN_EMAIL},
                {"Name": "email_verified", "Value": "true"},
            ],
            MessageAction="SUPPRESS",
        )
        cognito.admin_set_user_password(
            UserPoolId=pool_id,
            Username=ADMIN_EMAIL,
            Password=password,
            Permanent=True,
        )
        print(f"created staff user: {ADMIN_EMAIL}")
    pool_arn = cognito.describe_user_pool(UserPoolId=pool_id)["UserPool"]["Arn"]
    return pool_id, client_id, pool_arn


def ensure_role(iam):
    try:
        role = iam.get_role(RoleName=ROLE_NAME)["Role"]
        print(f"role exists: {ROLE_NAME}")
    except ClientError as error:
        if error.response["Error"]["Code"] != "NoSuchEntity":
            raise
        role = iam.create_role(
            RoleName=ROLE_NAME,
            AssumeRolePolicyDocument=json.dumps(
                {
                    "Version": "2012-10-17",
                    "Statement": [
                        {
                            "Effect": "Allow",
                            "Principal": {"Service": "lambda.amazonaws.com"},
                            "Action": "sts:AssumeRole",
                        }
                    ],
                }
            ),
            Description="Ayura Naturals customer portal API",
        )["Role"]
        print(f"created role: {ROLE_NAME}")
        time.sleep(10)

    iam.put_role_policy(
        RoleName=ROLE_NAME,
        PolicyName="ayuranaturals-portal-access",
        PolicyDocument=json.dumps(
            {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Effect": "Allow",
                        "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
                        "Resource": f"arn:aws:logs:{REGION}:{ACCOUNT_ID}:*",
                    },
                    {
                        "Effect": "Allow",
                        "Action": [
                            "dynamodb:GetItem",
                            "dynamodb:PutItem",
                            "dynamodb:UpdateItem",
                            "dynamodb:DeleteItem",
                            "dynamodb:Scan",
                            "dynamodb:Query",
                        ],
                        "Resource": [
                            f"arn:aws:dynamodb:{REGION}:{ACCOUNT_ID}:table/{CUSTOMERS_TABLE}",
                            f"arn:aws:dynamodb:{REGION}:{ACCOUNT_ID}:table/{BILLS_TABLE}",
                        ],
                    },
                    {
                        "Effect": "Allow",
                        "Action": ["s3:ListBucket"],
                        "Resource": f"arn:aws:s3:::{FILES_BUCKET}",
                    },
                    {
                        "Effect": "Allow",
                        "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
                        "Resource": f"arn:aws:s3:::{FILES_BUCKET}/*",
                    },
                ],
            }
        ),
    )
    return role["Arn"]


def lambda_zip():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.write(ROOT / "backend" / "lambda_function.py", "lambda_function.py")
    return buffer.getvalue()


def ensure_lambda(lambda_client, role_arn):
    payload = lambda_zip()
    environment = {
        "Variables": {
            "CUSTOMERS_TABLE": CUSTOMERS_TABLE,
            "BILLS_TABLE": BILLS_TABLE,
            "FILES_BUCKET": FILES_BUCKET,
        }
    }
    try:
        lambda_client.get_function(FunctionName=FUNCTION_NAME)
        lambda_client.update_function_code(FunctionName=FUNCTION_NAME, ZipFile=payload)
        lambda_client.get_waiter("function_updated").wait(FunctionName=FUNCTION_NAME)
        lambda_client.update_function_configuration(
            FunctionName=FUNCTION_NAME,
            Role=role_arn,
            Timeout=30,
            MemorySize=256,
            Environment=environment,
        )
        lambda_client.get_waiter("function_updated").wait(FunctionName=FUNCTION_NAME)
        print(f"updated lambda: {FUNCTION_NAME}")
    except ClientError as error:
        if error.response["Error"]["Code"] != "ResourceNotFoundException":
            raise
        for attempt in range(8):
            try:
                lambda_client.create_function(
                    FunctionName=FUNCTION_NAME,
                    Runtime="python3.12",
                    Role=role_arn,
                    Handler="lambda_function.lambda_handler",
                    Code={"ZipFile": payload},
                    Timeout=30,
                    MemorySize=256,
                    Environment=environment,
                    Description="Ayura Naturals customer portal API",
                )
                break
            except ClientError as create_error:
                if create_error.response["Error"]["Code"] not in {"InvalidParameterValueException", "ResourceConflictException"} or attempt == 7:
                    raise
                time.sleep(5)
        lambda_client.get_waiter("function_active").wait(FunctionName=FUNCTION_NAME)
        print(f"created lambda: {FUNCTION_NAME}")
    return lambda_client.get_function(FunctionName=FUNCTION_NAME)["Configuration"]["FunctionArn"]


def ensure_api(apigw, lambda_arn, pool_arn):
    apis = apigw.get_rest_apis(limit=100).get("items") or []
    api = next((item for item in apis if item["name"] == API_NAME), None)
    if not api:
        api = apigw.create_rest_api(
            name=API_NAME,
            description="Ayura Naturals customer portal",
            endpointConfiguration={"types": ["REGIONAL"]},
        )
        print(f"created api: {api['id']}")
    else:
        print(f"api exists: {api['id']}")
    api_id = api["id"]

    resources = apigw.get_resources(restApiId=api_id, limit=100).get("items") or []
    root_id = next(item["id"] for item in resources if item["path"] == "/")
    proxy = next((item for item in resources if item.get("path") == "/{proxy+}"), None)
    if not proxy:
        proxy = apigw.create_resource(restApiId=api_id, parentId=root_id, pathPart="{proxy+}")

    authorizers = apigw.get_authorizers(restApiId=api_id).get("items") or []
    authorizer = next((item for item in authorizers if item["name"] == "cognito"), None)
    if not authorizer:
        authorizer = apigw.create_authorizer(
            restApiId=api_id,
            name="cognito",
            type="COGNITO_USER_POOLS",
            providerARNs=[pool_arn],
            identitySource="method.request.header.Authorization",
        )
    authorizer_id = authorizer["id"]
    uri = f"arn:aws:apigateway:{REGION}:lambda:path/2015-03-31/functions/{lambda_arn}/invocations"

    for resource_id in (root_id, proxy["id"]):
        for method in ("GET", "POST", "PATCH", "DELETE", "OPTIONS"):
            try:
                apigw.get_method(restApiId=api_id, resourceId=resource_id, httpMethod=method)
            except ClientError as error:
                if error.response["Error"]["Code"] != "NotFoundException":
                    raise
                if method == "OPTIONS":
                    apigw.put_method(
                        restApiId=api_id,
                        resourceId=resource_id,
                        httpMethod=method,
                        authorizationType="NONE",
                    )
                else:
                    apigw.put_method(
                        restApiId=api_id,
                        resourceId=resource_id,
                        httpMethod=method,
                        authorizationType="COGNITO_USER_POOLS",
                        authorizerId=authorizer_id,
                    )
            apigw.put_integration(
                restApiId=api_id,
                resourceId=resource_id,
                httpMethod=method,
                type="AWS_PROXY",
                integrationHttpMethod="POST",
                uri=uri,
            )

    for response_type in (
        "UNAUTHORIZED",
        "ACCESS_DENIED",
        "DEFAULT_4XX",
        "DEFAULT_5XX",
        "MISSING_AUTHENTICATION_TOKEN",
        "EXPIRED_TOKEN",
    ):
        apigw.put_gateway_response(
            restApiId=api_id,
            responseType=response_type,
            responseParameters={
                "gatewayresponse.header.Access-Control-Allow-Origin": "'*'",
                "gatewayresponse.header.Access-Control-Allow-Headers": "'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token'",
                "gatewayresponse.header.Access-Control-Allow-Methods": "'GET,POST,PATCH,DELETE,OPTIONS'",
            },
        )

    apigw.create_deployment(restApiId=api_id, stageName="Prod", description="Ayura Naturals portal")
    return api_id


def allow_api_invoke(lambda_client, api_id):
    try:
        lambda_client.add_permission(
            FunctionName=FUNCTION_NAME,
            StatementId="apigateway-invoke",
            Action="lambda:InvokeFunction",
            Principal="apigateway.amazonaws.com",
            SourceArn=f"arn:aws:execute-api:{REGION}:{ACCOUNT_ID}:{api_id}/*/*/*",
        )
    except ClientError as error:
        if error.response["Error"]["Code"] != "ResourceConflictException":
            raise


def find_oac(cf):
    marker = None
    while True:
        kwargs = {"MaxItems": "100"}
        if marker:
            kwargs["Marker"] = marker
        page = cf.list_origin_access_controls(**kwargs)
        listing = page.get("OriginAccessControlList") or {}
        for item in listing.get("Items") or []:
            if item.get("Name") == OAC_NAME:
                return item["Id"]
        if not listing.get("IsTruncated"):
            return None
        marker = listing.get("NextMarker")


def find_distribution(cf):
    marker = None
    while True:
        kwargs = {"MaxItems": "100"}
        if marker:
            kwargs["Marker"] = marker
        page = cf.list_distributions(**kwargs)
        listing = page.get("DistributionList") or {}
        for item in listing.get("Items") or []:
            if item.get("Comment") == DISTRIBUTION_COMMENT:
                return item
        if not listing.get("IsTruncated"):
            return None
        marker = listing.get("NextMarker")


def ensure_distribution(cf, s3):
    existing = find_distribution(cf)
    if existing:
        print(f"distribution exists: {existing['Id']}")
        distribution_id = existing["Id"]
        domain = existing["DomainName"]
        arn = existing["ARN"]
    else:
        oac_id = find_oac(cf)
        if not oac_id:
            oac_id = cf.create_origin_access_control(
                OriginAccessControlConfig={
                    "Name": OAC_NAME,
                    "Description": "Ayura Naturals customer portal",
                    "SigningProtocol": "sigv4",
                    "SigningBehavior": "always",
                    "OriginAccessControlOriginType": "s3",
                }
            )["OriginAccessControl"]["Id"]
        created = cf.create_distribution(
            DistributionConfig={
                "CallerReference": f"ayuranaturals-portal-{int(time.time())}",
                "Comment": DISTRIBUTION_COMMENT,
                "Enabled": True,
                "DefaultRootObject": "index.html",
                "PriceClass": "PriceClass_200",
                "Origins": {
                    "Quantity": 1,
                    "Items": [
                        {
                            "Id": "s3-portal",
                            "DomainName": f"{WEB_BUCKET}.s3.{REGION}.amazonaws.com",
                            "OriginAccessControlId": oac_id,
                            "S3OriginConfig": {"OriginAccessIdentity": ""},
                        }
                    ],
                },
                "DefaultCacheBehavior": {
                    "TargetOriginId": "s3-portal",
                    "ViewerProtocolPolicy": "redirect-to-https",
                    "AllowedMethods": {
                        "Quantity": 2,
                        "Items": ["GET", "HEAD"],
                        "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]},
                    },
                    "Compress": True,
                    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
                },
                "CustomErrorResponses": {
                    "Quantity": 2,
                    "Items": [
                        {
                            "ErrorCode": 403,
                            "ResponsePagePath": "/index.html",
                            "ResponseCode": "200",
                            "ErrorCachingMinTTL": 0,
                        },
                        {
                            "ErrorCode": 404,
                            "ResponsePagePath": "/index.html",
                            "ResponseCode": "200",
                            "ErrorCachingMinTTL": 0,
                        },
                    ],
                },
                "Restrictions": {"GeoRestriction": {"RestrictionType": "none", "Quantity": 0}},
                "ViewerCertificate": {"CloudFrontDefaultCertificate": True},
                "HttpVersion": "http2and3",
            }
        )["Distribution"]
        distribution_id = created["Id"]
        domain = created["DomainName"]
        arn = created["ARN"]
        print(f"created distribution: {distribution_id}")

    s3.put_bucket_policy(
        Bucket=WEB_BUCKET,
        Policy=json.dumps(
            {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Sid": "AllowCloudFrontServicePrincipal",
                        "Effect": "Allow",
                        "Principal": {"Service": "cloudfront.amazonaws.com"},
                        "Action": "s3:GetObject",
                        "Resource": f"arn:aws:s3:::{WEB_BUCKET}/*",
                        "Condition": {"StringEquals": {"AWS:SourceArn": arn}},
                    }
                ],
            }
        ),
    )
    return distribution_id, domain


def write_outputs(pool_id, client_id, api_id, distribution_id, domain):
    api_base = f"https://{api_id}.execute-api.{REGION}.amazonaws.com/Prod"
    config = f"""// Resource identifiers for the Ayura Naturals portal. No secrets.
export const AWS_CONFIG = {{
  region: "{REGION}",
  userPoolId: "{pool_id}",
  userPoolClientId: "{client_id}",
  apiBase: "{api_base}",
}};

export function isAwsConfigured() {{
  return Boolean(
    AWS_CONFIG.userPoolId &&
      AWS_CONFIG.userPoolClientId &&
      AWS_CONFIG.apiBase
  );
}}
"""
    (ROOT / "frontend" / "src" / "constants" / "aws.js").write_text(config, encoding="utf-8")
    outputs = {
        "region": REGION,
        "userPoolId": pool_id,
        "userPoolClientId": client_id,
        "apiBase": api_base,
        "webBucket": WEB_BUCKET,
        "filesBucket": FILES_BUCKET,
        "customersTable": CUSTOMERS_TABLE,
        "billsTable": BILLS_TABLE,
        "distributionId": distribution_id,
        "siteUrl": f"https://{domain}",
        "adminEmail": ADMIN_EMAIL,
    }
    output_path = ROOT / "infra" / "outputs.json"
    output_path.write_text(json.dumps(outputs, indent=2), encoding="utf-8")
    print(json.dumps(outputs, indent=2))


def upload_site():
    outputs = json.loads((ROOT / "infra" / "outputs.json").read_text(encoding="utf-8"))
    s3 = client("s3")
    cf = client("cloudfront")
    dist_dir = ROOT / "frontend" / "dist"
    if not dist_dir.exists():
        raise SystemExit("frontend/dist is missing. Run npm run build first.")

    keys = []
    for path in dist_dir.rglob("*"):
        if not path.is_file():
            continue
        key = path.relative_to(dist_dir).as_posix()
        keys.append(key)
        extra = {
            "CacheControl": "no-cache, no-store, must-revalidate"
            if key == "index.html"
            else "public, max-age=31536000, immutable"
        }
        content_type = CONTENT_TYPES.get(path.suffix.lower())
        if content_type:
            extra["ContentType"] = content_type
        s3.upload_file(str(path), outputs["webBucket"], key, ExtraArgs=extra)
        print(f"uploaded {key}")

    existing = []
    token = None
    while True:
        kwargs = {"Bucket": outputs["webBucket"]}
        if token:
            kwargs["ContinuationToken"] = token
        listed = s3.list_objects_v2(**kwargs)
        existing.extend(obj["Key"] for obj in listed.get("Contents") or [])
        if not listed.get("IsTruncated"):
            break
        token = listed.get("NextContinuationToken")
    stale = [key for key in existing if key not in set(keys)]
    if stale:
        s3.delete_objects(Bucket=outputs["webBucket"], Delete={"Objects": [{"Key": key} for key in stale]})

    cf.create_invalidation(
        DistributionId=outputs["distributionId"],
        InvalidationBatch={"Paths": {"Quantity": 1, "Items": ["/*"]}, "CallerReference": str(time.time())},
    )
    print(f"uploaded site to {outputs['siteUrl']}")


def main():
    if "--upload" in sys.argv:
        upload_site()
        return

    password = os.environ.get("PORTAL_ADMIN_PASSWORD")
    if not password:
        raise SystemExit("Set PORTAL_ADMIN_PASSWORD before running this script.")

    dynamodb = client("dynamodb")
    s3 = client("s3")
    cognito = client("cognito-idp")
    iam = client("iam")
    lambda_client = client("lambda")
    apigw = client("apigateway")
    cf = client("cloudfront")

    ensure_table(dynamodb, CUSTOMERS_TABLE)
    ensure_table(dynamodb, BILLS_TABLE)
    ensure_bucket(s3, WEB_BUCKET)
    ensure_bucket(s3, FILES_BUCKET)
    pool_id, client_id, pool_arn = ensure_pool(cognito, password)
    role_arn = ensure_role(iam)
    lambda_arn = ensure_lambda(lambda_client, role_arn)
    api_id = ensure_api(apigw, lambda_arn, pool_arn)
    allow_api_invoke(lambda_client, api_id)
    distribution_id, domain = ensure_distribution(cf, s3)
    write_outputs(pool_id, client_id, api_id, distribution_id, domain)


if __name__ == "__main__":
    main()
