import json
import os
from datetime import date, timedelta
from decimal import Decimal
import boto3
import jwt
from boto3.dynamodb.types import TypeDeserializer

headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
}

MAX_GUESSES = 6


def deserialize_dynamodb_item(item):
    deserializer = TypeDeserializer()
    return {k: deserializer.deserialize(v) if isinstance(v, dict) else v for k, v in item.items()}


def convert_decimals(obj):
    if isinstance(obj, list):
        return [convert_decimals(i) for i in obj]
    elif isinstance(obj, dict):
        return {k: convert_decimals(v) for k, v in obj.items()}
    elif isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    else:
        return obj


def format_user_stats(raw_stats, today_date=None):
    today = today_date or date.today()
    today_str = today.strftime("%Y-%m-%d")
    yesterday_str = (today - timedelta(days=1)).strftime("%Y-%m-%d")

    raw = convert_decimals(raw_stats or {})
    stored_streak = int(raw.get("current_streak", 0))
    last_played_date = raw.get("last_played_date")

    # Reset displayed streak if the player missed a day after last_played_date was recorded.
    if last_played_date and last_played_date not in (today_str, yesterday_str):
        current_streak = 0
    else:
        current_streak = stored_streak

    raw_dist = raw.get("guess_distribution") or {}
    guess_distribution = {str(i): int(raw_dist.get(str(i), 0)) for i in range(1, MAX_GUESSES + 1)}

    raw_counts = raw.get("guess_counts") or {}
    guess_counts = {}
    if isinstance(raw_counts, dict):
        for word, count in raw_counts.items():
            if isinstance(word, str) and word.strip():
                try:
                    val = int(count)
                except (TypeError, ValueError):
                    continue
                if val > 0:
                    guess_counts[word.strip().lower()[:32]] = val

    return {
        "current_streak": current_streak,
        "max_streak": max(int(raw.get("max_streak", stored_streak)), stored_streak),
        "completed_games": int(raw.get("completed_games", 0)),
        "give_up_count": int(raw.get("give_up_count", 0)),
        "incorrect_guesses": int(raw.get("incorrect_guesses", 0)),
        "correct_guesses": int(raw.get("correct_guesses", 0)),
        "days_played": int(raw.get("days_played", 0)),
        "last_played_date": last_played_date,
        "guess_distribution": guess_distribution,
        "guess_counts": guess_counts,
    }


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method") or event.get("httpMethod")
    if method == "OPTIONS":
        return {
            "statusCode": 200,
            "headers": headers,
            "body": ""
        }

    try:
        jwt_secret = os.environ["JWT_SECRET"]
        body = json.loads(event.get("body") or "{}")
        token = body.get("token")

        if not token:
            return {
                "statusCode": 400,
                "headers": headers,
                "body": json.dumps({"error": "Missing token"})
            }

        try:
            payload = jwt.decode(token, jwt_secret, algorithms=["HS256"])
            user_id = payload.get("sub")
            if not user_id:
                return {
                    "statusCode": 401,
                    "headers": headers,
                    "body": json.dumps({"error": "Invalid token: missing user_id"})
                }
        except jwt.ExpiredSignatureError:
            return {
                "statusCode": 401,
                "headers": headers,
                "body": json.dumps({"error": "Token has expired"})
            }
        except jwt.InvalidTokenError:
            return {
                "statusCode": 401,
                "headers": headers,
                "body": json.dumps({"error": "Invalid token"})
            }

        dynamo = boto3.resource("dynamodb")
        table = dynamo.Table("defindle-users")

        response = table.get_item(Key={"id": user_id})

        if "Item" not in response:
            return {
                "statusCode": 404,
                "headers": headers,
                "body": json.dumps({"error": "User not found"})
            }

        user_stats = format_user_stats(response["Item"].get("stats", {}))

        return {
            "statusCode": 200,
            "headers": headers,
            "body": json.dumps({
                "stats": user_stats
            })
        }

    except Exception as e:
        return {
            "statusCode": 500,
            "headers": headers,
            "body": json.dumps({"error": str(e)})
        }
