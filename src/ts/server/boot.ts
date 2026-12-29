/// <reference path="../../typings/my.d.ts" />

require('source-map-support').install();

import 'reflect-metadata';
import Promise from 'bluebird';
import fs from 'fs';
import yargs from 'yargs';

export const argv = yargs(process.argv.slice(2)).parseSync();

(global as any).DEVELOPMENT = process.env.NODE_ENV !== 'production';
(global as any).BETA = !!argv.beta;
(global as any).TOOLS = !!argv.tools;
(global as any).SERVER = true;
(global as any).TIMING = false;
(global as any).TESTS = false;

Promise.promisifyAll(fs);
