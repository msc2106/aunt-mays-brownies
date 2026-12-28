import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { DeploymentStack } from '../lib/deployment-stack';

const env = { account: '123456789012', region: 'us-east-1' };
const certificateArn =
  'arn:aws:acm:us-east-1:123456789012:certificate/01234567-89ab-cdef-0123-456789abcdef';

describe('DeploymentStack', () => {
  test('creates a private S3 origin and HTTPS CloudFront distribution', () => {
    const app = new cdk.App();
    const stack = new DeploymentStack(app, 'TestStack', {
      env,
      notRoute53: false,
    });
    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
        ],
      },
    });
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
    template.resourceCountIs('AWS::CloudFront::Function', 1);
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
          FunctionAssociations: Match.arrayWith([
            Match.objectLike({ EventType: 'viewer-request' }),
          ]),
        }),
        Origins: Match.arrayWith([
          Match.objectLike({ OriginAccessControlId: Match.anyValue() }),
        ]),
      }),
    });
    template.resourceCountIs('Custom::CDKBucketDeployment', 1);
  });

  test('outputs manual DNS values when Route 53 is not used', () => {
    const app = new cdk.App();
    const stack = new DeploymentStack(app, 'ExternalDnsStack', {
      env,
      domainName: 'www.example.com',
      certificateArn,
      notRoute53: true,
    });
    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['www.example.com'],
        ViewerCertificate: Match.objectLike({ AcmCertificateArn: certificateArn }),
      }),
    });
    template.hasOutput('ManualDnsRecordName', {
      Value: 'www.example.com',
    });
    template.hasOutput('ManualDnsRecordValue', {
      Description: 'CNAME target (or ALIAS/ANAME target for an apex domain)',
    });
    template.hasOutput('CloudFrontAliasHostedZoneId', {
      Description: 'Hosted zone ID for DNS providers that support CloudFront aliases',
    });
    template.resourceCountIs('AWS::Route53::RecordSet', 0);
  });

  test('creates Route 53 A and AAAA aliases for a managed domain', () => {
    const app = new cdk.App();
    const stack = new DeploymentStack(app, 'Route53Stack', {
      env,
      domainName: 'www.example.com',
      certificate: acm.Certificate.fromCertificateArn(app, 'Certificate', certificateArn),
      hostedZone: route53.HostedZone.fromHostedZoneAttributes(app, 'HostedZone', {
        hostedZoneId: 'Z1234567890123',
        zoneName: 'example.com',
      }),
      notRoute53: false,
    });
    const template = Template.fromStack(stack);

    template.resourceCountIs('AWS::Route53::RecordSet', 2);
    template.hasResourceProperties('AWS::Route53::RecordSet', {
      Type: 'A',
      Name: 'www.example.com.',
    });
    template.hasResourceProperties('AWS::Route53::RecordSet', {
      Type: 'AAAA',
      Name: 'www.example.com.',
    });
    expect(template.findOutputs('ManualDnsRecordName')).toEqual({});
  });
});
