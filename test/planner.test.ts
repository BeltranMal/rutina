import assert from "node:assert/strict";
import {test} from "node:test";
import { available, CATALOG, catalogById, DEFAULT_SETTINGS, generatePlan, groupFor, machineKey, clonePlan, weeklyCoverage, estimateMinutes, planExercises } from "../src/planner.ts";
import { EMPTY, currentPlan, savePlan, activatePlan, sanitize, fromBackup, toBackup, sessionSummary } from "../src/state.ts";
import {slotKey} from "../src/program.ts";

test("propuesta 3 días para ganar músculo incluye grupos principales y pesos sin asignar",()=>{
 const p=generatePlan(DEFAULT_SETTINGS,{},"example","now");
 assert.equal(p.days.length,3);assert.equal(p.provisional,true);
 const ids=p.days.flatMap(d=>d.rows.map(r=>r.id));
 assert.equal(new Set(ids).size,ids.length);
 for(const d of p.days) {
   assert.ok(d.rows.length>=5);
   for(const g of ["quad","ham","chest","back","shoulder"])assert.ok(d.rows.some(r=>groupFor(r.catalogId)===g));
   assert.ok(estimateMinutes(d)<=60);
   assert.ok(planExercises(p,d.id).every(e=>e.start===0));
 }
 const volume=weeklyCoverage(p);assert.ok(volume.chest>=6);assert.ok(volume.quad>=6);
});

test("solo confirmadas nunca sugiere máquinas desconocidas ni no disponibles",()=>{
 const gym=DEFAULT_SETTINGS.gym;
 const inventory={[machineKey(gym,"prensa")]:{status:"confirmed" as const},[machineKey(gym,"hack-squat")]:{status:"unavailable" as const}};
 const settings={...DEFAULT_SETTINGS,confirmedOnly:true};
 const p=generatePlan(settings,inventory,"a","now");
 assert.deepEqual(available(settings,inventory).filter(id=>!catalogById(id)?.free),["prensa"]);
 assert.ok(p.days.every(d=>d.rows.every(r=>r.catalogId==="prensa")));
 assert.equal(p.provisional,false);assert.ok(!available(DEFAULT_SETTINGS,inventory).includes("hack-squat"));
});

test("4 días alternan torso/piernas, catálogo ampliado sin referencia inventada",()=>{
 const p=generatePlan({...DEFAULT_SETTINGS,days:4,experience:"trained"},{},"four","now");
 assert.deepEqual(p.days.map(d=>d.name),["Torso","Piernas","Torso","Piernas"]);
 assert.ok(CATALOG.length>18);
 assert.equal(CATALOG.find(e=>e.id==="extension-cuadriceps")?.hasReference,false);
 for(const d of p.days) assert.ok(estimateMinutes(d)<=60);
});

test("editar crea plan independiente y backup preserva series de planes anteriores",()=>{
 const old=generatePlan(DEFAULT_SETTINGS,{},"old","now");
 let s=savePlan(sanitize({...EMPTY,week:4}),old);
 assert.equal(s.week,1);
 const row=old.days[0].rows[0];
 s={...s,week:2,log:{[slotKey(2,row.id)]:{reps:[10,0],kg:[20,20],rir:[2,null]}}};
 const edited=clonePlan(old,"new","later");
 s=savePlan(s,edited);
 assert.equal(currentPlan(s)?.id,"new");assert.equal(s.week,1);
 s=activatePlan(s,"old");assert.equal(s.week,2);assert.equal(sessionSummary(s,old.days[0].id).sets,1);
 const back=fromBackup(JSON.stringify(toBackup(s,"2026-12-28T00:00:00Z")));
 assert.equal(back.plans.new.id,"new");
 assert.equal(back.log[slotKey(2,row.id)].kg[0],20);
 assert.equal(back.log[slotKey(2,row.id)].rir?.[0],2);
 assert.equal(back.week,2);
 assert.equal(activatePlan(back,null).week,4);
});

test("normal mode keeps a confirmed alternative when illustrated quad machines are unavailable",()=>{
  const gym=DEFAULT_SETTINGS.gym;
  const inventory={
    [machineKey(gym,"prensa")]:{status:"unavailable" as const},
    [machineKey(gym,"hack-squat")]:{status:"unavailable" as const},
    [machineKey(gym,"extension-cuadriceps")]:{status:"confirmed" as const},
  };
  const p=generatePlan(DEFAULT_SETTINGS,inventory,"fallback","now");
  assert.ok(p.days.every(d=>d.rows.some(r=>r.catalogId==="extension-cuadriceps")));
});
