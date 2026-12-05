# AWS Lambda CI/CD Setup

Pushes to `master` or `main` that touch `server/**` automatically trigger [.github/workflows/deploy-lambdas.yml](../.github/workflows/deploy-lambdas.yml) to package and redeploy only the changed Lambda functions (leaving existing Function URLs, `defindle-role`, environment variables, and Lambda layers intact).

The deploy script automatically inspects each live function's `Handler` setting in AWS so it works whether your function expects `lambda_function.py` or `<filename>.py` inside the zip.

## 1. Fill in your AWS Lambda function names

List your functions in `us-east-2`:

```powershell
aws lambda list-functions --region us-east-2 --query "Functions[].{Name:FunctionName,Handler:Handler}" --output table
```

Update [server/lambdas.json](lambdas.json) by replacing each `REPLACE_WITH_*` placeholder with your actual AWS Lambda function name(s). Each source file accepts either a single string or a list of function names (for example, if `server/daily.py` deploys to both a test and prod function).

> **Important checks before your first automated deploy:**
> - [daily.py](daily.py) currently hardcodes `BUCKET = 'defindle-test-bucket'`, while [custom_word.py](custom_word.py) uses `'defindle-bucket'`. Update `daily.py` (e.g., read `os.environ["BUCKET_NAME"]` or use the prod bucket) before pointing it at your `PROD_URL` Lambda.
> - Check the AWS Lambda Console for any manual edits you may have made directly in AWS that haven't been committed to `server/*.py`, because automated deploys overwrite the function code from git.

## 2. Configure GitHub Secrets for AWS

In your GitHub repository under **Settings → Secrets and variables → Actions**, configure **one** of the following:

### Option A (Recommended): OIDC IAM Role (`AWS_ROLE_ARN`)
1. Create (or reuse) the GitHub OIDC identity provider in AWS IAM: `token.actions.githubusercontent.com` with audience `sts.amazonaws.com`.
2. Create an IAM role whose trust policy restricts `token.actions.githubusercontent.com:sub` to `repo:<your-github-username>/gamegrid:*` (or `ref:refs/heads/master`).
3. Attach an IAM policy granting minimal Lambda deploy permissions:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "lambda:GetFunction",
           "lambda:GetFunctionConfiguration",
           "lambda:UpdateFunctionCode"
         ],
         "Resource": "arn:aws:lambda:us-east-2:*:function:*"
       }
     ]
   }
   ```
4. Add `AWS_ROLE_ARN` as a repository secret in GitHub.

### Option B: IAM User Access Keys
Add `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` as repository secrets in GitHub using an IAM user with the same Lambda permissions above.

## 3. Lambda Layer Note

This workflow runs `aws lambda update-function-code` only, so your existing AWS Lambda layer (matching the packages in the gitignored `python/` directory such as `PyJWT`, `google-auth`, and `requests`) stays attached and unchanged.
