#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { DeploymentStack } from '../lib/deployment-stack';

const app = new cdk.App();

function contextString(key: string): string {
  const value = app.node.tryGetContext(key);
  if (typeof value !== 'string') {
    throw new Error(`Set the "${key}" value in deployment/cdk.json context.`);
  }
  return value.trim();
}

function contextBoolean(key: string): boolean {
  const value = app.node.tryGetContext(key);
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`The "${key}" context value must be true or false.`);
}

function validateDomain(value: string): string | undefined {
  const domain = value.replace(/\.$/, '').toLowerCase();
  if (!domain) return undefined;

  const validDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/;
  if (!validDomain.test(domain)) {
    throw new Error(`Invalid domain name in cdk.json context: "${value}".`);
  }
  return domain;
}

const region = contextString('region');
const domainName = validateDomain(contextString('domain'));
const hostedZoneDomain = validateDomain(contextString('hostedZoneDomain')) ?? domainName;
const notRoute53 = contextBoolean('notRoute53');
const certificateArn = contextString('certificateArn');
const account = process.env.CDK_DEFAULT_ACCOUNT;

if (hostedZoneDomain && !domainName) {
  throw new Error('Set domain when hostedZoneDomain is configured.');
}
if (certificateArn && !domainName) {
  throw new Error('Set domain when certificateArn is configured.');
}
if (notRoute53 && domainName && !certificateArn) {
  throw new Error(
    'For an external DNS domain, set certificateArn to an issued ACM certificate ARN from us-east-1.',
  );
}
if (notRoute53 && !domainName && certificateArn) {
  throw new Error('certificateArn is only used with a configured external DNS domain.');
}
if (!notRoute53 && certificateArn) {
  throw new Error('certificateArn is only used when notRoute53 is true.');
}
if (certificateArn && certificateArn.split(':')[3] !== 'us-east-1') {
  throw new Error('CloudFront certificates must be in the us-east-1 region.');
}

const env = { account, region };
let certificate: acm.ICertificate | undefined;
let hostedZone: route53.IHostedZone | undefined;
let crossRegionReferences = false;

if (domainName && !notRoute53) {
  const lookupDomain = hostedZoneDomain ?? domainName;
  const certificateStack = new cdk.Stack(app, 'SiteCertificateStack', {
    env: { account, region: 'us-east-1' },
    crossRegionReferences: region !== 'us-east-1',
  });
  hostedZone = route53.HostedZone.fromLookup(certificateStack, 'SiteHostedZone', {
    domainName: lookupDomain,
  });
  certificate = new acm.Certificate(certificateStack, 'SiteCertificate', {
    domainName,
    validation: acm.CertificateValidation.fromDns(hostedZone),
  });
  crossRegionReferences = region !== 'us-east-1';
}

new DeploymentStack(app, 'DeploymentStack', {
  env,
  crossRegionReferences,
  domainName,
  certificate,
  certificateArn: notRoute53 ? certificateArn || undefined : undefined,
  hostedZone: notRoute53 ? undefined : hostedZone,
  notRoute53,
});
