#!/usr/bin/env bash
# Scripted end-to-end test of the full UX-Brief pipeline against the live dev
# server (localhost:3000) + Supabase + Claude. Run with: bash scripts/e2e.sh
#
# Requires the dev server to be running (npm run dev). Uses `node` for JSON
# parsing (jq is not assumed to be present).
set -euo pipefail

BASE="${BASE:-http://localhost:3000}"
PASS=0
FAIL=0

pass() { echo "  PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  FAIL: $1"; FAIL=$((FAIL+1)); }

# jq-free JSON field reader: jget '<json>' '<node expression on parsed var d>'
jget() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);let v=eval(process.argv[1]);if(v===undefined||v===null)v="";if(typeof v==="object")v=JSON.stringify(v);process.stdout.write(String(v))})' "$1"; }

ANSWERS_A='{"primaryAudience":"UAE families, performance-driven","painPoints":"tap water distrust","audienceRefs":"WHOOP","launchKpi":"500 subscriptions in 30 days","ninetyDayKpi":"3% homepage->checkout CVR","metricOwner":"growth team","techConstraints":"Webflow","budgetTimeline":"Q3, AED 80k","regulatory":"Arabic RTL","hardNos":"no stock photography","layerPurpose":"convert paid traffic to subscription trials fast","successState":"starts subscription flow","entryPoints":["Paid social ad","Organic search"],"journeyMap":"land->hero->proof->pricing->checkout","dropRisk":"hero clarity","mustHave":["Hero","Pricing block","Subscription CTA","Trust badges"],"niceToHave":"interactive filter demo","remove":"blog carousel","aboveFold":"headline + product + price + CTA","scrollOrder":"1 hero 2 social proof 3 product 4 pricing","mobileDelta":"sticky CTA bar","refSites":"WHOOP, Dyson","openFlags":"pricing tiers undecided"}'

ANSWERS_B='{"primaryAudience":"affluent wellness-seekers","painPoints":"want a premium ritual, not a gadget","audienceRefs":"Aesop, Aqua Carpatica","launchKpi":"brand awareness, press pickups","ninetyDayKpi":"organic brand search lift","metricOwner":"brand team","techConstraints":"Webflow","budgetTimeline":"Q3","regulatory":"Arabic RTL","hardNos":"no aggressive discounting, no clutter","layerPurpose":"establish Wisewell as the premium water brand","successState":"feels the brand is aspirational and explores the range","entryPoints":["Direct / brand recall","Referral link"],"journeyMap":"land->emotional hero->brand story->product range","dropRisk":"too much sales pressure breaks the mood","mustHave":["Hero","Video","Testimonials / reviews"],"niceToHave":"editorial lookbook","remove":"comparison table, pricing above fold","aboveFold":"emotional brand statement + single understated CTA","scrollOrder":"1 hero 2 brand story 3 product trio 4 testimonials","mobileDelta":"full-bleed imagery stacks","refSites":"Aesop, Aqua Carpatica","openFlags":"how prominent should price be"}'

echo "=============================================="
echo "STEP 1: Create session (2 stakeholders)"
echo "=============================================="
CREATE=$(curl -s -X POST "$BASE/api/sessions" -H 'content-type: application/json' \
  -d '{"projectName":"E2E Wisewell Homepage","createdBy":"e2e","emails":["alex@e2e.test","sam@e2e.test"],"minRespondents":2}')
SID=$(echo "$CREATE" | jget 'd.session.id')
LINKCOUNT=$(echo "$CREATE" | jget 'd.links.length')
URL1=$(echo "$CREATE" | jget 'd.links[0].url')
URL2=$(echo "$CREATE" | jget 'd.links[1].url')
TOKEN1=$(echo "$URL1" | sed -E 's/.*token=//')
TOKEN2=$(echo "$URL2" | sed -E 's/.*token=//')
echo "  session.id = $SID"
echo "  links = $LINKCOUNT"
echo "  token1 = $TOKEN1"
echo "  token2 = $TOKEN2"
[ "$LINKCOUNT" = "2" ] && pass "2 links returned" || fail "expected 2 links, got $LINKCOUNT"
[ -n "$SID" ] && pass "session id present" || { fail "no session id; raw: $CREATE"; exit 1; }

echo
echo "=============================================="
echo "STEP 2: Stakeholder 1 (Alex) full brief flow"
echo "=============================================="
echo "-- 2a validate-token --"
V1=$(curl -s "$BASE/api/sessions/$SID/validate-token?token=$TOKEN1")
V1VALID=$(echo "$V1" | jget 'd.valid')
V1PROJ=$(echo "$V1" | jget 'd.session.projectName')
echo "  valid=$V1VALID projectName=$V1PROJ"
[ "$V1VALID" = "true" ] && pass "token1 valid" || fail "token1 not valid: $V1"
[ "$V1PROJ" = "E2E Wisewell Homepage" ] && pass "projectName matches" || fail "projectName mismatch: $V1PROJ"

echo "-- 2b create respondent --"
R1=$(curl -s -X POST "$BASE/api/sessions/$SID/respondents" -H 'content-type: application/json' \
  -d "{\"name\":\"Alex\",\"role\":\"Growth PM\",\"layer\":\"Layer 2 · UX + Performance\",\"answers\":$ANSWERS_A,\"token\":\"$TOKEN1\"}")
RID1=$(echo "$R1" | jget 'd.respondentId')
echo "  respondentId = $RID1"
[ -n "$RID1" ] && pass "Alex respondent created" || { fail "no respondentId: $R1"; }

echo "-- 2c generate concept (Claude) --"
G1=$(curl -s -X POST "$BASE/api/generate" -H 'content-type: application/json' \
  -d "{\"respondentId\":\"$RID1\",\"sessionId\":\"$SID\",\"name\":\"Alex\",\"role\":\"Growth PM\",\"layer\":\"Layer 2 · UX + Performance\",\"answers\":$ANSWERS_A}")
HEAD1=$(echo "$G1" | jget 'd.concept.hero.headline')
echo "  Alex hero.headline = $HEAD1"
[ -n "$HEAD1" ] && pass "Alex concept.hero.headline present" || fail "no headline: $G1"

echo
echo "=============================================="
echo "STEP 3: Stakeholder 2 (Sam) full brief flow"
echo "=============================================="
echo "-- 3a validate-token --"
V2=$(curl -s "$BASE/api/sessions/$SID/validate-token?token=$TOKEN2")
V2VALID=$(echo "$V2" | jget 'd.valid')
echo "  valid=$V2VALID"
[ "$V2VALID" = "true" ] && pass "token2 valid" || fail "token2 not valid: $V2"

echo "-- 3b create respondent --"
R2=$(curl -s -X POST "$BASE/api/sessions/$SID/respondents" -H 'content-type: application/json' \
  -d "{\"name\":\"Sam\",\"role\":\"Brand Lead\",\"layer\":\"Layer 1 · Brand + SEO\",\"answers\":$ANSWERS_B,\"token\":\"$TOKEN2\"}")
RID2=$(echo "$R2" | jget 'd.respondentId')
echo "  respondentId = $RID2"
[ -n "$RID2" ] && pass "Sam respondent created" || fail "no respondentId: $R2"

echo "-- 3c generate concept (Claude) --"
G2=$(curl -s -X POST "$BASE/api/generate" -H 'content-type: application/json' \
  -d "{\"respondentId\":\"$RID2\",\"sessionId\":\"$SID\",\"name\":\"Sam\",\"role\":\"Brand Lead\",\"layer\":\"Layer 1 · Brand + SEO\",\"answers\":$ANSWERS_B}")
HEAD2=$(echo "$G2" | jget 'd.concept.hero.headline')
echo "  Sam hero.headline = $HEAD2"
[ -n "$HEAD2" ] && pass "Sam concept.hero.headline present" || fail "no headline: $G2"

echo
echo "=============================================="
echo "STEP 4: Run diff (Claude)"
echo "=============================================="
D=$(curl -s -X POST "$BASE/api/diff" -H 'content-type: application/json' -d "{\"sessionId\":\"$SID\"}")
echo "$D" > /tmp/e2e-diff.json
COUNTS=$(echo "$D" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const it=d.diff.items;const c={aligned:0,tension:0,priority:0};it.forEach(i=>c[i.type]=(c[i.type]||0)+1);const namedTension=it.find(i=>i.type==="tension"&&Array.isArray(i.respondents)&&i.respondents.some(r=>/Alex|Sam/.test(r)));const anyTension=it.find(i=>i.type==="tension");process.stdout.write(JSON.stringify({c,total:it.length,namedTensionText:namedTension?namedTension.text:"",namedTensionWho:namedTension?namedTension.respondents:[],anyTensionText:anyTension?anyTension.text:"",anyTensionWho:anyTension?(anyTension.respondents||[]):[]}))})')
ALIGNED=$(echo "$COUNTS" | jget 'd.c.aligned')
TENSION=$(echo "$COUNTS" | jget 'd.c.tension')
PRIORITY=$(echo "$COUNTS" | jget 'd.c.priority')
NTTEXT=$(echo "$COUNTS" | jget 'd.namedTensionText')
NTWHO=$(echo "$COUNTS" | jget 'd.namedTensionWho')
ANYTTEXT=$(echo "$COUNTS" | jget 'd.anyTensionText')
ANYTWHO=$(echo "$COUNTS" | jget 'd.anyTensionWho')
echo "  counts: aligned=$ALIGNED tension=$TENSION priority=$PRIORITY"
echo "  a tension naming a stakeholder: who=$NTWHO"
echo "    text: $NTTEXT"
echo "  (fallback) any tension: who=$ANYTWHO text: $ANYTTEXT"
[ "${ALIGNED:-0}" -ge 1 ] && pass "has aligned" || fail "no aligned item"
[ "${TENSION:-0}" -ge 1 ] && pass "has tension" || fail "no tension item"
[ "${PRIORITY:-0}" -ge 1 ] && pass "has priority" || fail "no priority item"
if [ -n "$NTTEXT" ]; then pass "tension names Alex and/or Sam"; \
  elif echo "$ANYTTEXT" | grep -qi "Alex\|Sam"; then pass "tension references Alex/Sam in text"; \
  else fail "no tension references a named stakeholder"; fi

echo
echo "=============================================="
echo "STEP 5: Snapshot (dashboard poll source)"
echo "=============================================="
S=$(curl -s "$BASE/api/sessions/$SID/snapshot")
CARDS=$(echo "$S" | jget 'd.cards.length')
DIFFLEN=$(echo "$S" | jget 'd.diff ? d.diff.length : 0')
echo "  cards.length = $CARDS  diff.length = $DIFFLEN"
[ "$CARDS" = "2" ] && pass "2 cards" || fail "expected 2 cards, got $CARDS"
[ "${DIFFLEN:-0}" -ge 1 ] && pass "diff non-empty" || fail "diff empty"

echo
echo "=============================================="
echo "STEP 6: Figma feed (plugin consumer)"
echo "=============================================="
F=$(curl -s "$BASE/api/figma-feed?sessionId=$SID&token=$TOKEN1")
FINFO=$(echo "$F" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const L=d.layouts||[];const allHead=L.every(l=>l.page&&l.page.hero&&l.page.hero.headline);const sorted=L.every(l=>{const sec=l.page.sections||[];for(let i=1;i<sec.length;i++){if(sec[i].order<sec[i-1].order)return false}return true});process.stdout.write(JSON.stringify({layouts:L.length,allHead,sorted,synthesisNull:d.synthesis===null,synthItems:d.synthesis?d.synthesis.items.length:0}))})')
FLAY=$(echo "$FINFO" | jget 'd.layouts')
FHEAD=$(echo "$FINFO" | jget 'd.allHead')
FSORT=$(echo "$FINFO" | jget 'd.sorted')
FSNULL=$(echo "$FINFO" | jget 'd.synthesisNull')
FSITEMS=$(echo "$FINFO" | jget 'd.synthItems')
echo "  layouts=$FLAY allHaveHeadline=$FHEAD sectionsSorted=$FSORT synthesisNull=$FSNULL synthesisItems=$FSITEMS"
[ "$FLAY" = "2" ] && pass "2 layouts" || fail "expected 2 layouts, got $FLAY"
[ "$FHEAD" = "true" ] && pass "each layout has page.hero.headline" || fail "missing headline in a layout"
[ "$FSORT" = "true" ] && pass "page.sections sorted by order" || fail "sections not sorted"
[ "$FSNULL" = "false" ] && pass "synthesis non-null" || fail "synthesis is null"

echo
echo "=============================================="
echo "STEP 7: Sessions list"
echo "=============================================="
SL=$(curl -s "$BASE/api/sessions")
SLINFO=$(echo "$SL" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const row=d.sessions.find(x=>x.id===process.argv[1]);process.stdout.write(JSON.stringify(row?{found:true,respondentCount:row.respondentCount,status:row.status}:{found:false}))})' "$SID")
SLFOUND=$(echo "$SLINFO" | jget 'd.found')
SLRC=$(echo "$SLINFO" | jget 'd.respondentCount')
SLSTATUS=$(echo "$SLINFO" | jget 'd.status')
echo "  found=$SLFOUND respondentCount=$SLRC status=$SLSTATUS"
[ "$SLFOUND" = "true" ] && pass "E2E session in list" || fail "session not in list"
[ "$SLRC" = "2" ] && pass "respondentCount=2" || fail "respondentCount=$SLRC"
[ "$SLSTATUS" = "diffed" ] && pass "status=diffed" || fail "status=$SLSTATUS"

echo
echo "=============================================="
echo "RESULT: PASS=$PASS FAIL=$FAIL  (session $SID)"
echo "=============================================="
[ "$FAIL" -eq 0 ]
