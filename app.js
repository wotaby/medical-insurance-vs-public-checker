/* 民間医療保険 vs 公的保障＆新NISA チェッカー — pure logic + thin UI. localStorage key: medical_insurance_vs_public_checker_v1 */
(function (root) {
  'use strict';
  var STORE_KEY = 'medical_insurance_vs_public_checker_v1';
  // 高額療養費 令和8年8月〜9年7月 (参考目安 2026年12月時点)
  var TIERS = {
    a: { label: '区分ア（年収約1,160万円〜）', base: 270300, thr: 901000, multi: 140100, annual: 1680000 },
    i: { label: '区分イ（約770〜1,160万円）', base: 179100, thr: 597000, multi: 93000, annual: 1110000 },
    u: { label: '区分ウ（約370〜770万円）', base: 85800, thr: 286000, multi: 44400, annual: 530000 },
    e: { label: '区分エ（〜約370万円）', base: 61500, thr: null, multi: 44400, annual: 530000 },
    o: { label: '区分オ（住民税非課税）', base: 36900, thr: null, multi: 24600, annual: 290000 }
  };
  function tierFor(annualIncomeMan, nonTaxable) {
    if (nonTaxable) return 'o';
    if (annualIncomeMan >= 1160) return 'a';
    if (annualIncomeMan >= 770) return 'i';
    if (annualIncomeMan >= 370) return 'u';
    return 'e';
  }
  function num(v) { v = Number(v); return isFinite(v) && v > 0 ? v : 0; }
  function highCost(tier, totalMedical) {
    var t = TIERS[tier], x = num(totalMedical);
    if (t.thr === null) return t.base;
    return Math.round(t.base + Math.max(0, x - t.thr) * 0.01);
  }
  function lifeDeductionIncome(x, special) {
    x = num(x);
    if (x <= 20000) return x;
    if (x <= 40000) return x / 2 + 10000;
    if (x <= 80000) return x / 4 + 20000;
    if (!special) return 40000;
    return Math.min(60000, x / 4 + 30000); // 令和8・9年分 23歳未満扶養親族あり特例（一般生命のみ）
  }
  function lifeDeductionResident(x) {
    x = num(x);
    if (x <= 12000) return x;
    if (x <= 32000) return x / 2 + 6000;
    if (x <= 56000) return x / 4 + 14000;
    return 28000;
  }
  function annuityFV(monthly, annualRatePct, years) {
    var m = num(monthly), n = Math.round(num(years) * 12), r = num(annualRatePct) / 100 / 12;
    if (!n || !m) return 0;
    if (r === 0) return m * n;
    return Math.round(m * ((Math.pow(1 + r, n) - 1) / r));
  }
  function analyze(i) {
    var tier = tierFor(num(i.incomeMan), i.nonTaxable);
    var kind = i.health; // kyokai | kenpo | kokuho
    var cost = num(i.totalMedical) || 1000000;
    var hc = highCost(tier, cost);
    var fukaCap = num(i.fukaCap) || 25000;
    var hasFuka = kind === 'kenpo' && !!i.hasFuka;
    var effective = hasFuka ? Math.min(hc, fukaCap) : hc;
    var monthlyIncome = num(i.incomeMan) * 10000 / 12;
    var sickPay = (kind === 'kokuho') ? 0 : Math.round(monthlyIncome * 2 / 3);
    var savings = num(i.savingsMan) * 10000;
    var reserveNeeded = Math.round(effective + monthlyIncome * (kind === 'kokuho' ? 3 : 1));
    var covered = savings >= reserveNeeded;
    var premium = num(i.premium), annualPremium = premium * 12;
    var years = num(i.years) || 20;
    var totalPremium = annualPremium * years;
    var nisaFV = annuityFV(premium, i.rate === undefined || i.rate === '' ? 4 : i.rate, years);
    var dIncome = lifeDeductionIncome(annualPremium, !!i.under23), dRes = lifeDeductionResident(annualPremium);
    var incomeRate = (i.incomeTaxRatePct === undefined ? 5 : num(i.incomeTaxRatePct)) / 100;
    var taxSaving = Math.round(dIncome * incomeRate + dRes * 0.10);
    var daily = num(i.dailyBenefit) || 5000;
    var breakevenDays = (annualPremium && daily) ? Math.ceil(annualPremium / daily) : 0; // 年間保険料を取り戻す入院日数
    var traps = [];
    if (hasFuka && premium > 0) traps.push('① 付加給付（上限' + fukaCap.toLocaleString() + '円目安）で実質自己負担が小さく、医療保険がほぼ不要な可能性');
    if (i.type === 'savings' && premium > 0) traps.push('② 貯蓄型・外貨建ては元本割れ＆新NISAとの機会損失（' + Math.max(0, nisaFV - totalPremium).toLocaleString() + '円の差）に注意');
    if (premium > 0 && taxSaving < annualPremium) traps.push('③ 生命保険料控除の節税は年約' + taxSaving.toLocaleString() + '円で、年間保険料' + annualPremium.toLocaleString() + '円には遠く及ばない');
    if (kind === 'kokuho') traps.push('④ 国保は傷病手当金なし。差額ベッド代・食事代・先進医療は高額療養費の対象外');
    else traps.push('④ 差額ベッド代・食事代・先進医療は高額療養費の対象外（別途貯蓄で備える）');
    var verdict;
    if (i.type === 'savings' && premium > 0) verdict = 'review';
    else if (covered) verdict = 'enough';
    else verdict = 'minimal';
    return { tier: tier, highCost: hc, effective: effective, hasFuka: hasFuka, sickPay: sickPay,
      sickPayNote: kind === 'kokuho' ? '国保は傷病手当金の対象外' : '通算1年6か月（簡易概算）',
      reserveNeeded: reserveNeeded, covered: covered, annualPremium: annualPremium, totalPremium: totalPremium,
      nisaFV: nisaFV, diff: nisaFV - totalPremium, deductionIncome: dIncome, deductionResident: dRes, taxSaving: taxSaving,
      breakevenDays: breakevenDays, traps: traps, verdict: verdict };
  }
  var VERDICT = {
    enough: '公的保障＋貯蓄で十分（民間保険は原則不要）',
    minimal: '最低限の掛け捨てのみ検討（貯蓄不足または国保のため）',
    review: '貯蓄型・高額保険は見直し推奨'
  };
  var api = { TIERS: TIERS, tierFor: tierFor, highCost: highCost, lifeDeductionIncome: lifeDeductionIncome,
    lifeDeductionResident: lifeDeductionResident, annuityFV: annuityFV, analyze: analyze, VERDICT: VERDICT, STORE_KEY: STORE_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MedCheck = api;

  // ---- UI ----
  if (typeof document === 'undefined') return;
  var $ = function (id) { return document.getElementById(id); };
  var yen = function (n) { return Math.round(n).toLocaleString() + '円'; };
  var FIELDS = ['incomeMan', 'health', 'hasFuka', 'fukaCap', 'nonTaxable', 'savingsMan', 'type', 'premium', 'dailyBenefit', 'years', 'rate', 'totalMedical', 'under23', 'incomeTaxRatePct'];
  function read() {
    var o = {};
    FIELDS.forEach(function (f) { var e = $(f); if (!e) return; o[f] = e.type === 'checkbox' ? e.checked : e.value; });
    return o;
  }
  var PRESETS = {
    newbie: { incomeMan: 350, health: 'kyokai', savingsMan: 100, type: 'term', premium: 3000 },
    kenpo: { incomeMan: 500, health: 'kenpo', hasFuka: true, savingsMan: 150, type: 'savings', premium: 18000 },
    free: { incomeMan: 400, health: 'kokuho', savingsMan: 30, type: 'none', premium: 0 },
    dual: { incomeMan: 600, health: 'kenpo', hasFuka: false, savingsMan: 300, type: 'term', premium: 4000, under23: true }
  };
  function render() {
    var r = analyze(read()), t = TIERS[r.tier];
    var h = '<div class="badge">' + VERDICT[r.verdict] + '</div>';
    h += '<div class="card"><h3>公的保障の防御力 <span class="tag">参考目安（2026年12月時点）</span></h3><ul>' +
      '<li>' + t.label + '：月額上限 ' + yen(t.base) + '／多数回該当 ' + yen(t.multi) + '／年間上限 ' + yen(t.annual) + '</li>' +
      '<li>総医療費の1か月自己負担（高額療養費）：' + yen(r.highCost) + '</li>' +
      (r.hasFuka ? '<li>付加給付適用後の実質負担：' + yen(r.effective) + '</li>' : '') +
      '<li>傷病手当金（月額目安）：' + yen(r.sickPay) + '（' + r.sickPayNote + '）</li>' +
      '<li>必要な生活防衛資金の目安：' + yen(r.reserveNeeded) + '（手元：' + yen(num(read().savingsMan) * 10000) + '）</li></ul></div>';
    h += '<div class="card"><h3>保険料 vs 新NISA <span class="tag">参考目安</span></h3><ul>' +
      '<li>年間保険料：' + yen(r.annualPremium) + '／総額：' + yen(r.totalPremium) + '</li>' +
      '<li>新NISA積立想定：' + yen(r.nisaFV) + '（差額 ' + yen(r.diff) + '）</li>' +
      '<li>生命保険料控除の節税額（年）：約' + yen(r.taxSaving) + '</li>' +
      '<li>年間保険料を取り戻すのに必要な入院日数：' + r.breakevenDays + '日</li></ul></div>';
    h += '<div class="card"><h3>4大トラップ</h3><ul>' + r.traps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>';
    $('result').innerHTML = h;
    r._checklist = checklist(r);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(read())); } catch (e) {}
  }
  function checklist(r) {
    return ['□ 勤務先の健保組合HPで「一部負担還元金（付加給付）」を検索する',
      '□ 貯蓄型保険の「解約返戻金」と「払済保険への変更可否」を証券で確認する',
      '□ 必要な場合も共済・ネット生保の掛け捨てに限定する',
      '□ 差額ベッド代・先進医療に備える貯蓄額を決める'].join('\n');
  }
  function init() {
    try { var s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); if (s) FIELDS.forEach(function (f) { var e = $(f); if (e && s[f] !== undefined) { if (e.type === 'checkbox') e.checked = !!s[f]; else e.value = s[f]; } }); } catch (e) {}
    FIELDS.forEach(function (f) { var e = $(f); if (e) e.addEventListener('input', render); });
    document.querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PRESETS[b.getAttribute('data-preset')];
        FIELDS.forEach(function (f) { var e = $(f); if (!e) return; var v = p[f]; if (e.type === 'checkbox') e.checked = !!v; else if (v !== undefined) e.value = v; });
        render();
      });
    });
    $('copy').addEventListener('click', function () {
      var txt = checklist(); try { navigator.clipboard.writeText(txt); $('copy').textContent = 'コピーしました'; } catch (e) { window.prompt('コピーしてください', txt); }
    });
    render();
  }
  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
