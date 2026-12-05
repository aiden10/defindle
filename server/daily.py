import json
import os
import boto3
from datetime import date, datetime
import hashlib

s3 = boto3.client('s3')
BUCKET = os.environ.get('BUCKET_NAME', 'defindle-bucket')
MIN_ARCHIVE_DATE = date(2025, 6, 19)

headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
}


def s3_read_json(key):
    response = s3.get_object(Bucket=BUCKET, Key=key)
    return json.loads(response['Body'].read().decode())


def s3_write_json(key, data):
    s3.put_object(Bucket=BUCKET, Key=key, Body=json.dumps(data))


def parse_requested_date(requested_date, today_date=None):
    today = today_date or date.today()
    if not requested_date:
        return today

    try:
        parsed = datetime.strptime(requested_date, "%Y-%m-%d").date()
    except ValueError:
        raise ValueError("Invalid date format. Expected YYYY-MM-DD.")

    if parsed > today:
        raise ValueError("Cannot request a future date.")
    if parsed < MIN_ARCHIVE_DATE:
        raise ValueError(f"Archive dates start on {MIN_ARCHIVE_DATE.strftime('%Y-%m-%d')}.")

    return parsed


def select_word_for_date(definitions, date_string):
    allowed_words = list(definitions.keys())
    hash_int = int(hashlib.md5(date_string.encode()).hexdigest(), 16)
    word = ""
    while word not in definitions:
        hash_int += 1
        word = allowed_words[hash_int % len(allowed_words)]
    return word, definitions[word]


def get_daily_word(requested_date=None, today_date=None):
    today = today_date or date.today()
    today_str = today.strftime("%Y-%m-%d")
    target_date = parse_requested_date(requested_date, today)
    date_string = target_date.strftime("%Y-%m-%d")
    is_archive = date_string != today_str

    if not is_archive:
        try:
            cache = s3_read_json("cache.json")
            if cache.get("day") == date_string:
                return {
                    "word": cache["word"],
                    "definition": cache["definition"],
                    "date": date_string,
                    "today": today_str,
                    "isArchive": False,
                }
        except Exception:
            pass

    definitions = s3_read_json("all_definitions.json")
    word, definition = select_word_for_date(definitions, date_string)

    if not is_archive:
        cache = {"day": date_string, "word": word, "definition": definition}
        s3_write_json("cache.json", cache)

    return {
        "word": word,
        "definition": definition,
        "date": date_string,
        "today": today_str,
        "isArchive": is_archive,
    }


def lambda_handler(event, context):
    method = event.get("requestContext", {}).get("http", {}).get("method") or event.get("httpMethod")
    if method == "OPTIONS":
        return {
            "statusCode": 200,
            "headers": headers,
            "body": ""
        }

    query_params = event.get("queryStringParameters") or {}
    requested_date = query_params.get("date")

    try:
        word_info = get_daily_word(requested_date=requested_date)
    except ValueError as ve:
        return {
            "headers": headers,
            "statusCode": 400,
            "body": json.dumps({"error": str(ve)})
        }
    except Exception as e:
        return {
            "headers": headers,
            "statusCode": 500,
            "body": json.dumps({"error": str(e)})
        }

    return {
        "headers": headers,
        "statusCode": 200,
        "body": json.dumps(word_info)
    }
