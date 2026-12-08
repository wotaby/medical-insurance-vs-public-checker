const m=require('../app.js');const i=JSON.parse(process.argv[2]);const o={};
if(process.argv[3]==='raw'){
 if(i.tier)o.highCost=m.highCost(i.tier,i.cost);
 if(i.x!==undefined){o.ded=m.lifeDeductionIncome(i.x,i.special);o.res=m.lifeDeductionResident(i.x);}
 if(i.m!==undefined)o.fv=m.annuityFV(i.m,i.r,i.y);
 console.log(JSON.stringify(o));
}else console.log(JSON.stringify(m.analyze(i)));
