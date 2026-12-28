# Aunt May's Brownies — AWS deployment

This CDK app publishes the Vite-built site in `../site/dist` to a private S3 bucket and serves it through CloudFront. The bucket is accessible only to the distribution through Origin Access Control (OAC). CloudFront redirects HTTP to HTTPS and rewrites extensionless URLs to `index.html` for the TanStack Router client-side routes.

## Deployment settings

Set these values in `cdk.json` under `context` before deploying. They can also be overridden with `-c key=value` on a CDK CLI command.

| Context key | Default | Meaning |
| --- | --- | --- |
| `region` | `us-east-1` | AWS region for the S3 bucket and deployment stack. CloudFront is global. |
| `domain` | `""` | Full hostname for the site, such as `www.example.com`. Leave blank to use the CloudFront-provided hostname. |
| `hostedZoneDomain` | `""` | Optional Route 53 hosted-zone name. Defaults to `domain`; set this when the hostname is in a parent zone, for example `www.example.com` in the `example.com` zone. |
| `notRoute53` | `false` | Set to `true` if the domain's DNS is not managed by Route 53. Otherwise, the app assumes Route 53 manages it. |
| `certificateArn` | `""` | Required only when `notRoute53` is `true` and `domain` is set. Supply an already-issued ACM certificate ARN from `us-east-1` that covers the hostname. |

When `domain` is configured and `notRoute53` is false, the app looks up the public hosted zone, requests an ACM certificate with DNS validation in `us-east-1`, and creates Route 53 A and AAAA alias records. The certificate is in a separate stack so it can remain in `us-east-1` even if the site stack is deployed elsewhere.

When `notRoute53` is true, no Route 53 records are created. The certificate must already exist and be issued in ACM `us-east-1`; the stack outputs the hostname, CloudFront target, and CloudFront hosted zone ID for manual DNS setup. Use a CNAME for a subdomain. For an apex/root hostname, use your DNS provider's ALIAS/ANAME or CNAME-flattening feature. The certificate must cover the configured `domain`.

The S3 bucket is retained if the stack is deleted. The bucket deployment prunes files no longer present in the site build and invalidates CloudFront after publishing.

## Deploy

Prerequisites: Bun for the site build, Node.js/npm for this CDK app, active AWS credentials for the target account, and the required DNS/certificate setup described above. **Set `CDK_DEFAULT_ACCOUNT` in the environment before running CDK commands.** The Route 53 hosted-zone context lookup requires the stack account to be explicit during synthesis; specifying an account in the `cdk bootstrap` target does not replace this environment variable for the app.

For example, with the AWS CLI configured for the intended profile:

```sh
export CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
```

Alternatively, set it directly to the 12-digit AWS account ID. Keep it set for bootstrap, synth, diff, and deploy commands.

1. Configure the context values in `cdk.json` (or override them on each CDK command).
2. Build the frontend from the repository root:

   ```sh
   cd site
   bun install
   bun run build
   ```

3. Install deployment dependencies and bootstrap the target environment, if needed:

   ```sh
   cd ../deployment
   npm ci
   npx cdk bootstrap "aws://${CDK_DEFAULT_ACCOUNT}/REGION"
   ```

   For a Route 53-managed custom domain with the site stack in a region other than `us-east-1`, also bootstrap the certificate stack's region:

   ```sh
   npx cdk bootstrap "aws://${CDK_DEFAULT_ACCOUNT}/us-east-1"
   ```

4. Build and test the CDK app, then review the synthesized resources and changes:

   ```sh
   npm run build
   npm test
   npx cdk synth
   npx cdk diff --all
   ```

5. Deploy after reviewing the diff:

   ```sh
   npx cdk deploy --all
   ```

The `WebsiteUrl` and `CloudFrontDistributionDomainName` stack outputs identify the published site. In external DNS mode, also use the `ManualDns*` outputs and `CloudFrontAliasHostedZoneId` when creating records with your DNS provider.

### One-command deployment

After installing dependencies, configuring context, and bootstrapping the required environment(s), run this from the repository root:

```sh
./scripts/deploy.sh
```

The script builds the frontend, runs the CDK stack tests, then deploys all stacks. If `CDK_DEFAULT_ACCOUNT` is unset, it attempts to detect the account using the active AWS CLI credentials/profile. Any arguments passed to the script are forwarded to `cdk deploy --all`, so context overrides can be supplied as `./scripts/deploy.sh -c region=us-west-2 -c domain=www.example.com`.

### Example: override context on the command line

For Route 53-managed DNS, use the values from your domain and hosted zone:

```sh
npx cdk deploy --all \
  -c region=us-west-2 \
  -c domain=www.example.com \
  -c hostedZoneDomain=example.com \
  -c notRoute53=false
```

For DNS managed outside Route 53, supply an issued `us-east-1` ACM certificate ARN:

```sh
npx cdk deploy --all \
  -c region=us-west-2 \
  -c domain=www.example.com \
  -c notRoute53=true \
  -c certificateArn=arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE
```

## Cost estimate

For a small site with around 10,000 page views per month, typical global traffic should remain below CloudFront's current pay-as-you-go Free Tier allowances: 1 TB of data transfer out, 10 million HTTP(S) requests, and 2 million CloudFront Function invocations per month. The current build is under 1 MiB, so S3 storage is negligible; origin transfer from S3 to CloudFront is free. Expect roughly **$0.01–$0.10/month** without a custom DNS zone, depending mostly on S3 origin requests and cache misses.

If this deployment needs a new Route 53 public hosted zone, add about **$0.50/month** for the zone and domain-registration charges. An existing hosted zone is already billed separately. Costs depend on region, traffic, cache misses, and AWS pricing changes. See [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/) and [S3 pricing](https://aws.amazon.com/s3/pricing/).
