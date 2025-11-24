#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { BoxPocStack } from '../lib/box-poc-stack';

const app = new cdk.App();
new BoxPocStack(app, 'BoxPocStack', {
  env: { 
    account: process.env.CDK_DEFAULT_ACCOUNT, 
    region: process.env.CDK_DEFAULT_REGION 
  },
});
