import json
import os
from datetime import date, timedelta
from decimal import Decimal
import boto3
from botocore.exceptions import ClientError
import jwt

headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
}

VALID_OUTCOMES = {"correct", "incorrect_guesses", "give_up"}
MAX_GUESSES = 6
MAX_TRACKED_WORDS = 50


def convert_decimals(obj):
    if isinstance(obj, list):
        return [convert_decimals(i) for i in obj]
    elif isinstance(obj, dict):
        return {k: convert_decimals(v) for k, v in obj.items()}
    elif isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    else:
        return obj


def default_guess_distribution():
    return {str(i): 0 for i in range(1, MAX_GUESSES + 1)}


def normalize_guess_counts(raw_counts):
    if not isinstance(raw_counts, dict):
        return {}
    cleaned = {}
    for word, count in raw_counts.items():
        if isinstance(word, str) and word.strip():
            try:
                val = int(count)
            except (TypeError, ValueError):
                continue
            if val > 0:
                cleaned[word.strip().lower()[:32]] = val
    return cleaned


def normalize_stats(raw_stats):
    raw = convert_decimals(raw_stats or {})
    current_streak = int(raw.get("current_streak", 0))
    raw_dist = raw.get("guess_distribution") or {}
    dist = default_guess_distribution()
    for key in dist:
        dist[key] = int(raw_dist.get(key, 0))

    return {
        "current_streak": current_streak,
        "max_streak": max(int(raw.get("max_streak", current_streak)), current_streak),
        "completed_games": int(raw.get("completed_games", 0)),
        "give_up_count": int(raw.get("give_up_count", 0)),
        "incorrect_guesses": int(raw.get("incorrect_guesses", 0)),
        "correct_guesses": int(raw.get("correct_guesses", 0)),
        "days_played": int(raw.get("days_played", 0)),
        "last_played_date": raw.get("last_played_date"),
        "guess_distribution": dist,
        "guess_counts": normalize_guess_counts(raw.get("guess_counts")),
    }


def apply_daily_result(existing_stats, result, today_date=None):
    today = today_date or date.today()
    today_str = today.strftime("%Y-%m-%d")
    yesterday_str = (today - timedelta(days=1)).strftime("%Y-%m-%d")

    stats = normalize_stats(existing_stats)

    result_date = result.get("date") or today_str
    if result_date != today_str:
        return stats, False, "not_today"

    if stats.get("last_played_date") == today_str:
        return stats, False, "already_recorded"

    outcome = result.get("outcome")
    if outcome not in VALID_OUTCOMES:
        raise ValueError("Invalid outcome")

    incorrect_guesses = result.get("incorrect_guesses", 0)
    total_guesses = result.get("total_guesses", incorrect_guesses)
    if (
        isinstance(incorrect_guesses, bool)
        or isinstance(total_guesses, bool)
        or not isinstance(incorrect_guesses, int)
        or not isinstance(total_guesses, int)
    ):
        raise ValueError("Guess counts must be integers")

    if incorrect_guesses < 0 or incorrect_guesses > MAX_GUESSES:
        raise ValueError("Invalid incorrect_guesses count")
    if total_guesses < 0 or total_guesses > MAX_GUESSES:
        raise ValueError("Invalid total_guesses count")
    if outcome == "correct" and (total_guesses < 1 or incorrect_guesses >= MAX_GUESSES):
        raise ValueError("Invalid guess counts for a correct outcome")

    prev_date = stats.get("last_played_date")
    prev_streak = stats["current_streak"]

    if outcome == "correct":
        if prev_date == yesterday_str or (prev_date is None and prev_streak > 0):
            new_streak = prev_streak + 1
        else:
            new_streak = 1
    else:
        new_streak = 0

    new_dist = dict(stats["guess_distribution"])
    if outcome == "correct":
        bucket = str(total_guesses)
        new_dist[bucket] = new_dist.get(bucket, 0) + 1

    new_guess_counts = dict(stats["guess_counts"])
    raw_words = result.get("guessed_words")
    if isinstance(raw_words, list):
        for raw_word in raw_words[:MAX_GUESSES]:
            if isinstance(raw_word, str):
                cleaned_word = raw_word.strip().lower()[:32]
                if cleaned_word:
                    new_guess_counts[cleaned_word] = new_guess_counts.get(cleaned_word, 0) + 1
    if len(new_guess_counts) > MAX_TRACKED_WORDS:
        top_items = sorted(new_guess_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:MAX_TRACKED_WORDS]
        new_guess_counts = dict(top_items)

    updated = {
        "current_streak": new_streak,
        "max_streak": max(stats["max_streak"], new_streak),
        "completed_games": stats["completed_games"] + 1,
        "give_up_count": stats["give_up_count"] + (1 if outcome == "give_up" else 0),
        "incorrect_guesses": stats["incorrect_guesses"] + incorrect_guesses,
        "correct_guesses": stats["correct_guesses"] + (1 if outcome == "correct" else 0),
        "days_played": stats["days_played"] + 1,
        "last_played_date": today_str,
        "guess_distribution": new_dist,
        "guess_counts": new_guess_counts,
    }
    return updated, True, None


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
        result = body.get("result")

        if not token:
            return {
                "statusCode": 400,
                "headers": headers,
                "body": json.dumps({"error": "Missing token"})
            }

        if not isinstance(result, dict):
            return {
                "statusCode": 400,
                "headers": headers,
                "body": json.dumps({"error": "Missing or invalid 'result' payload"})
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

        user_resp = table.get_item(Key={"id": user_id})
        if "Item" not in user_resp:
            return {
                "statusCode": 404,
                "headers": headers,
                "body": json.dumps({"error": "User not found"})
            }

        existing_stats = user_resp["Item"].get("stats", {})
        today_str = date.today().strftime("%Y-%m-%d")

        try:
            new_stats, should_update, skip_reason = apply_daily_result(existing_stats, result)
        except ValueError as ve:
            return {
                "statusCode": 400,
                "headers": headers,
                "body": json.dumps({"error": str(ve)})
            }

        if not should_update:
            return {
                "statusCode": 200,
                "headers": headers,
                "body": json.dumps({
                    "message": "Daily stats not updated",
                    "updated": False,
                    "already_recorded": skip_reason == "already_recorded",
                    "reason": skip_reason,
                    "updated_stats": new_stats,
                })
            }

        try:
            response = table.update_item(
                Key={"id": user_id},
                UpdateExpression="SET stats = :stats",
                ConditionExpression="attribute_not_exists(stats.last_played_date) OR stats.last_played_date <> :today",
                ExpressionAttributeValues={
                    ":stats": new_stats,
                    ":today": today_str,
                },
                ReturnValues="UPDATED_NEW"
            )
            updated_stats = normalize_stats(response["Attributes"]["stats"])
            return {
                "statusCode": 200,
                "headers": headers,
                "body": json.dumps({
                    "message": "Stats updated successfully",
                    "updated": True,
                    "already_recorded": False,
                    "updated_stats": updated_stats,
                })
            }
        except ClientError as ce:
            if ce.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
                refreshed = table.get_item(Key={"id": user_id})
                current_stats = normalize_stats(refreshed.get("Item", {}).get("stats", {}))
                return {
                    "statusCode": 200,
                    "headers": headers,
                    "body": json.dumps({
                        "message": "Daily stats already recorded for today",
                        "updated": False,
                        "already_recorded": True,
                        "reason": "already_recorded",
                        "updated_stats": current_stats,
                    })
                }
            raise

    except Exception as e:
        return {
            "statusCode": 500,
            "headers": headers,
            "body": json.dumps({"error": str(e)})
        }
