import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53Targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import { Construct } from 'constructs';

export interface DeploymentStackProps extends cdk.StackProps {
  readonly domainName?: string;
  readonly certificate?: acm.ICertificate;
  readonly certificateArn?: string;
  readonly hostedZone?: route53.IHostedZone;
  readonly notRoute53: boolean;
}

export class DeploymentStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DeploymentStackProps) {
    super(scope, id, props);

    const { domainName, hostedZone, notRoute53 } = props;
    if (props.certificate && props.certificateArn) {
      throw new Error('Provide either a certificate or certificateArn, not both.');
    }
    const certificate = props.certificate ?? (props.certificateArn
      ? acm.Certificate.fromCertificateArn(this, 'ImportedSiteCertificate', props.certificateArn)
      : undefined);

    if (domainName && !certificate) {
      throw new Error('A certificate is required when a custom domain is configured.');
    }
    if (domainName && !notRoute53 && !hostedZone) {
      throw new Error('A Route 53 hosted zone is required unless notRoute53 is true.');
    }
    if (notRoute53 && hostedZone) {
      throw new Error('A hosted zone must not be supplied when notRoute53 is true.');
    }
    if (!domainName && (certificate || hostedZone)) {
      throw new Error('A custom domain is required when a certificate or hosted zone is supplied.');
    }

    const siteDistPath = path.resolve(__dirname, '../../site/dist');
    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const origin = origins.S3BucketOrigin.withOriginAccessControl(bucket);
    const spaRouter = new cloudfront.Function(this, 'SpaRouter', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`function handler(event) {
  var request = event.request;
  var uri = request.uri;

  // Vite emits files with extensions; extensionless paths are client-side routes.
  if (uri !== '/' && !uri.includes('.')) {
    request.uri = '/index.html';
  }

  return request;
}`),
      comment: 'Serve the Vite app shell for client-side routes',
    });

    const hashedAssetsCache = new cloudfront.CachePolicy(this, 'HashedAssetsCache', {
      minTtl: cdk.Duration.days(365),
      defaultTtl: cdk.Duration.days(365),
      maxTtl: cdk.Duration.days(365),
      enableAcceptEncodingBrotli: true,
      enableAcceptEncodingGzip: true,
    });
    const dataCache = new cloudfront.CachePolicy(this, 'CookbookDataCache', {
      minTtl: cdk.Duration.seconds(0),
      defaultTtl: cdk.Duration.minutes(5),
      maxTtl: cdk.Duration.days(1),
      enableAcceptEncodingBrotli: true,
      enableAcceptEncodingGzip: true,
    });
    const htmlResponseHeaders = new cloudfront.ResponseHeadersPolicy(this, 'HtmlResponseHeaders', {
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
            override: true,
          },
        ],
      },
    });
    const assetResponseHeaders = new cloudfront.ResponseHeadersPolicy(this, 'AssetResponseHeaders', {
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
            override: true,
          },
        ],
      },
    });
    const dataResponseHeaders = new cloudfront.ResponseHeadersPolicy(this, 'DataResponseHeaders', {
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Cache-Control',
            value: 'public, max-age=300',
            override: true,
          },
        ],
      },
    });

    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      defaultRootObject: 'index.html',
      domainNames: domainName ? [domainName] : undefined,
      certificate,
      minimumProtocolVersion: certificate
        ? cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021
        : undefined,
      defaultBehavior: {
        origin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        responseHeadersPolicy: htmlResponseHeaders,
        compress: true,
        functionAssociations: [
          {
            function: spaRouter,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          },
        ],
      },
      additionalBehaviors: {
        '/assets/*': {
          origin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: hashedAssetsCache,
          responseHeadersPolicy: assetResponseHeaders,
          compress: true,
        },
        '/data/*': {
          origin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: dataCache,
          responseHeadersPolicy: dataResponseHeaders,
          compress: true,
        },
      },
    });

    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [s3deploy.Source.asset(siteDistPath)],
      destinationBucket: bucket,
      distribution,
      distributionPaths: ['/*'],
      prune: true,
      retainOnDelete: true,
    });

    if (domainName && hostedZone) {
      const aliasTarget = route53.RecordTarget.fromAlias(
        new route53Targets.CloudFrontTarget(distribution),
      );

      new route53.ARecord(this, 'SiteAliasA', {
        zone: hostedZone,
        recordName: domainName,
        target: aliasTarget,
      });
      new route53.AaaaRecord(this, 'SiteAliasAaaa', {
        zone: hostedZone,
        recordName: domainName,
        target: aliasTarget,
      });
    }

    new cdk.CfnOutput(this, 'WebsiteUrl', {
      value: `https://${domainName ?? distribution.distributionDomainName}`,
      description: 'Public HTTPS URL for the cookbook site',
    });
    new cdk.CfnOutput(this, 'CloudFrontDistributionDomainName', {
      value: distribution.distributionDomainName,
      description: 'CloudFront distribution hostname',
    });

    if (domainName && notRoute53) {
      new cdk.CfnOutput(this, 'ManualDnsRecordName', {
        value: domainName,
        description: 'Create this DNS record with your DNS provider',
      });
      new cdk.CfnOutput(this, 'ManualDnsRecordValue', {
        value: distribution.distributionDomainName,
        description: 'CNAME target (or ALIAS/ANAME target for an apex domain)',
      });
      new cdk.CfnOutput(this, 'CloudFrontAliasHostedZoneId', {
        value: route53Targets.CloudFrontTarget.getHostedZoneId(this),
        description: 'Hosted zone ID for DNS providers that support CloudFront aliases',
      });
      new cdk.CfnOutput(this, 'ManualDnsRecordTypeGuidance', {
        value: 'CNAME for a subdomain; ALIAS/ANAME flattening for an apex domain',
        description: 'Choose the record type supported by your DNS provider',
      });
    }
  }
}
