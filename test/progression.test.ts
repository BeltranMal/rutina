import assert from "node:assert/strict";
import {test} from "node:test";
import {coach} from "../src/progression.ts";
import {exerciseById} from "../src/program.ts";
import type {SetEntry} from "../src/state.ts";
const ex={...exerciseById("prensa")!,sets:2,repMin:8,repMax:12,inc:2.5,start:0};
const entry=(reps:number[],kg:number[],rir?:(number|null)[]):SetEntry=>({reps,kg,rir});
test("primera sesión: objetivo claro sin inventar carga",()=>{
 const a=coach(ex,0,undefined);assert.equal(a.reps,10);assert.equal(a.kind,"initial");assert.equal(a.suggestedKg,undefined);
});
test("progresión de 10 a 11 a 12, luego carga con margen y vuelta a 8",()=>{
 assert.equal(coach(ex,50,entry([10,10],[50,50],[2,3])).reps,11);
 assert.equal(coach(ex,50,entry([11,11],[50,50],[2,2])).reps,12);
 const before=entry([12,12],[50,50],[2,3]);
 const a=coach(ex,50,before);assert.equal(a.kind,"load");assert.equal(a.reps,12);assert.equal(a.suggestedKg,52.5);
 assert.equal(coach(ex,52.5,before).reps,8);
 assert.deepEqual(before.kg,[50,50]);
});
test("sin confirmación de esfuerzo, con cansancio, datos parciales o cargas mezcladas, sin aumento",()=>{
 for(const e of [entry([12,12],[50,50]),entry([12,12],[50,50],[2,null]),entry([12,12],[50,50],[1,2]),entry([12,0],[50,50],[2,null]),entry([12,12],[50,55],[4,4])]){
  const a=coach(ex,50,e);assert.notEqual(a.kind,"load");assert.equal(a.suggestedKg,undefined);
 }
 assert.equal(coach(ex,50,entry([7,7],[50,50],[2,2])).kind,"lighter");
});
test("no sugiere un salto grande ni carga sin base",()=>{
 const a=coach({...ex,inc:10},30,entry([12,12],[30,30],[4,4]));assert.equal(a.kind,"load");assert.equal(a.suggestedKg,undefined);
 assert.equal(coach(ex,0,entry([12,12],[0,0],[2,2])).suggestedKg,undefined);
});
