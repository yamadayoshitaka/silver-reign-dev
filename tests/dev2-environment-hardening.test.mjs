import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createDev2Environment,terrainWeatherFrame} from '../src/core/dev2-environment-runtime.mjs';
const profile=JSON.parse(fs.readFileSync(new URL('../design/dev2-world-runtime-profile.json',import.meta.url)));
const source=JSON.parse(fs.readFileSync(new URL('../data/migration/dev2-erindor/source/environment-master.json',import.meta.url)));
const clone=x=>structuredClone(x);
test('reject missing environment profile and non-finite calendar rate',()=>{assert.throws(()=>createDev2Environment(source,{sourceEnvironmentId:source.id,calendar:null,sky:null}),/missing environment configuration/);const p=clone(profile.environment);p.calendar.minutesPerSecond=Infinity;assert.throws(()=>createDev2Environment(source,p),/calendar policy mismatch/);});
test('reject invalid environment patch without modifying current state',()=>{const env=createDev2Environment(source,profile.environment);const before=env.getState();assert.throws(()=>env.set(null),/invalid state patch/);assert.throws(()=>env.set({hour:Infinity}),/invalid environment state/);assert.deepEqual(env.getState(),before);});
test('reject calendar day overflow',()=>{const env=createDev2Environment(source,profile.environment,{day:Number.MAX_SAFE_INTEGER-1,hour:23.99});assert.throws(()=>env.advance(60),/calendar overflow/);});
test('reject malformed terrain material ID',()=>assert.throws(()=>terrainWeatherFrame(null,{weather:'clear',season:'summer'},profile.environment.surfaceWeather),/invalid terrain material ID/));
test('reject invalid surface coefficients',()=>{const policy=clone(profile.environment.surfaceWeather);policy.roadSnowFactor=NaN;assert.throws(()=>terrainWeatherFrame('ROAD',{weather:'snow',season:'winter'},policy),/invalid surface weather coefficients/);});

test('environment advance leaves state unchanged when calendar exceeds safe range',()=>{const env=createDev2Environment(source,profile.environment,{day:Number.MAX_SAFE_INTEGER-1,hour:23.99});const before=env.getState();assert.throws(()=>env.advance(60),/calendar overflow/);assert.deepEqual(env.getState(),before);});

test('environment refuses duplicate animation bindings',()=>{const m=clone(source);m.animationBindings.push({...m.animationBindings[0]});assert.throws(()=>createDev2Environment(m,profile.environment),/duplicate animation binding ID/);});
test('environment refuses degenerate sky interpolation',()=>{const p=clone(profile.environment);p.sky.solarDaylightEnd=p.sky.solarDaylightStart;assert.throws(()=>createDev2Environment(source,p),/invalid sky profile/);});

test('environment rejects nonfinite duration without mutating state',()=>{const env=createDev2Environment(source,profile.environment);const before=env.getState();assert.throws(()=>env.advance(Infinity),/invalid update duration/);assert.deepEqual(env.getState(),before);});
