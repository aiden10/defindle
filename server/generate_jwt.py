import json
import os
import time
import boto3
import jwt
from google.auth.transport import requests as grequests
from google.oauth2 import id_token

headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
}

google_request = grequests.Request()
dynamo = boto3.resource("dynamodb")
table = dynamo.Table("defindle-users")


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method") or event.get("httpMethod")
    if method == "OPTIONS":
        return {
            "statusCode": 200,
            "headers": headers,
            "body": ""
        }

    jwt_secret = os.environ["JWT_SECRET"]
    google_client_id = os.environ["GOOGLE_CLIENT_ID"]
    body = json.loads(event.get("body") or "{}")
    token = body.get("token")

    try:
        idinfo = id_token.verify_oauth2_token(
            token,
            google_request,
            google_client_id
        )

        user_id = idinfo["sub"]
        email = idinfo.get("email")

        payload = {
            "sub": user_id,
            "email": email,
            "iat": int(time.time()),
        }
        app_token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        response = table.get_item(Key={"id": user_id})

        if "Item" in response:
            table.update_item(
                Key={"id": user_id},
                UpdateExpression="SET #t = :token",
                ExpressionAttributeNames={"#t": "token"},
                ExpressionAttributeValues={":token": app_token}
            )
        else:
            table.put_item(
                Item={
                    "id": user_id,
                    "email": email,
                    "token": app_token,
                    "stats": {
                        "current_streak": 0,
                        "max_streak": 0,
                        "completed_games": 0,
                        "give_up_count": 0,
                        "incorrect_guesses": 0,
                        "correct_guesses": 0,
                        "days_played": 0,
                        "last_played_date": None,
                        "guess_distribution": {
                            "1": 0,
                            "2": 0,
                            "3": 0,
                            "4": 0,
                            "5": 0,
                            "6": 0
                        },
                        "guess_counts": {}
                    }
                }
            )

        return {
            "statusCode": 200,
            "headers": headers,
            "body": json.dumps({"token": app_token})
        }

    except Exception as e:
        return {
            "statusCode": 401,
            "headers": headers,
            "body": json.dumps({"error": str(e)})
        }
