import {test} from "node:test";
import assert from "node:assert/strict";
import {blankProfile,normalizeCoach,recordBodyWeight,profileSettings,activeWeight} from "../src/coach-profile.ts";
import {generatePlan,estimateMinutes,DEFAULT_SETTINGS} from "../src/planner.ts";
import {sanitize,savePlan,fromBackup,toBackup} from "../src/state.ts";
test("old histories migrate without requiring body metrics",()=>{const s=sanitize({week:4,weights:{},log:{}});assert.equal(s.coachProfile,null);assert.equal(s.week,4)});
test("profile body metrics validate and do not create a lifting weight",()=>{const p=normalizeCoach({...blankProfile(),name:" Test ",age:23,height:175,bodyWeights:[{date:"2026-12-28",kg:70}],settings:{...DEFAULT_SETTINGS,days:2,minutes:30,excluded:["prensa"]}})!;assert.equal(p.age,23);assert.equal(p.name,"Test");assert.equal(activeWeight(p),70);const plan=generatePlan(profileSettings(p),{},"test","2026-12-28");assert.equal(plan.days.length,2);assert.ok(plan.days.every(d=>d.rows.length>0&&estimateMinutes(d)<=30&&!d.rows.some(r=>r.catalogId==="prensa")));const state=savePlan({...sanitize({}),coachProfile:p},plan);assert.equal(fromBackup(JSON.stringify(toBackup(state,"2026-12-28"))).coachProfile?.height,175)});
test("weight entries are chronological, duplicate day replaces only that day, invalid values ignored",()=>{let p=recordBodyWeight(blankProfile(),70,"2026-12-28");p=recordBodyWeight(p,71,"2026-12-29");p=recordBodyWeight(p,70.4,"2026-12-28");p=recordBodyWeight(p,-1,"2026-12-30");assert.deepEqual(p.bodyWeights,[{date:"2026-12-28",kg:70.4},{date:"2026-12-29",kg:71}])});
