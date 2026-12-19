// Static markup for the welcome page story. The 3D engine in silk-engine.js fills and moves it.
export const MARKUP = `<div id="bg"><i></i></div><div id="grid"></div>
<canvas id="gl" aria-hidden="true"></canvas>
<div id="fx" aria-hidden="true"><svg id="lines"></svg></div>
<header><nav>
  <a class="brand" href="/welcome"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="12" r="6.5" stroke="#fff" stroke-width="1.6"/><circle cx="9" cy="12" r="2" fill="#fff"/><path d="M9 5.5h9.5M9 18.5h9.5" stroke="#fff" stroke-width="1.6"/><path d="M18.5 5.5v13" stroke="#34d399" stroke-width="1.6"/></svg>RollCall</a>
  <div class="links"><a href="#features">Stock</a><a href="#features">Bills</a><a href="#features">Money</a><a href="#features">Marketplaces</a><a href="#features">Queries</a></div>
  <div class="right"><a class="si" href="/login">Sign in</a><a class="sbtn w" href="/login">Open the demo</a></div>
</nav></header>

<section id="story" aria-label="How a mill bill becomes stock and money">
<div id="scenes"><div class="in">
  <!-- 0 hero -->
  <div class="sc" data-k="0" style="top:clamp(110px,17vh,170px);max-width:600px">
    <p class="eye mono"><b></b>Stock and billing app for cloth shops</p>
    <h1>Every roll counted,<br><span>the day it lands.</span></h1>
    <p class="lede">RollCall reads each mill bill the moment it arrives, puts every roll on its rack, and writes it to your books. No registers, no month-end rush.</p>
    <div class="cta"><a class="sbtn g" href="/login">Open the demo ↗</a><a class="sbtn" href="#features">See features</a></div>
  </div>
  <div class="sc foot" data-k="0">
    <div class="scard" style="width:300px">
      <div class="top mono"><span>DECEMBER, LIVE</span><span>214 ROLLS IN</span></div>
      <div class="big">₹18,42,036</div>
      <div class="bar"><i style="width:34%;background:#3b82f6"></i><i style="width:22%;background:#f97316"></i><i style="width:18%;background:#8b5cf6"></i><i style="width:14%;background:#10b981"></i><i style="width:12%;background:#eab308"></i></div>
      <div class="leg"><span style="--c:#3b82f6">Cotton 34%</span><span style="--c:#f97316">Silk 22%</span><span style="--c:#8b5cf6">Denim 18%</span><span style="--c:#10b981">Linen 14%</span></div>
    </div>
    <div class="stat"><b>Roll-wise</b><small>lot, grade and rack per roll</small></div>
    <div class="stat"><b>3</b><small>marketplaces, one stock</small></div>
    <div class="stat"><b>P&amp;L</b><small>profit and loss every month</small></div>
  </div>
  <!-- 1 bills in -->
  <div class="sc" data-k="1" style="top:clamp(110px,17vh,170px);max-width:420px">
    <p class="eye mono"><b></b>01 / The problem</p>
    <h2 class="huge">Bills in.</h2>
    <p class="lede" style="margin-top:clamp(28px,12vh,110px)">Mill packing lists arrive as PDFs and Excel sheets, with handwritten chits on the side. Every mill prices by grade differently, and none of it is stock until someone types it in.</p>
  </div>
  <!-- 2 reading -->
  <div class="sc" data-k="2" id="readSc" style="top:clamp(100px,13vh,140px);right:clamp(40px,5vw,64px);width:min(520px,44%)">
    <p class="eye mono"><b></b>02 / Reading</p>
    <h2>Reads every roll,<br><span>not only the total.</span></h2>
    <div class="scard" style="margin-top:26px;padding:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px 10px"><div class="tabs"><span class="on">JSON</span><span>FIELDS</span><span>RAW TEXT</span></div><span class="mono" style="font-size:10px;letter-spacing:.12em;color:#34d399" id="matched">MATCHED · 0 OF 10</span></div>
      <pre id="json"></pre>
    </div>
    <div class="counts"><div>ROLLS <b id="cRolls">0</b></div><div>METERS <b id="cMeters">0</b></div><div id="cBillsBox">BILLS CHECKED <b id="cBills">0 of 2</b></div></div>
  </div>
  <!-- 3 ledger -->
  <div class="sc" data-k="3" style="top:clamp(110px,15vh,160px);max-width:440px">
    <p class="eye mono"><b></b>03 / Money</p>
    <h2>Profit and loss,<br><span>without the register.</span></h2>
    <p class="lede">Sales, mill bills, rent and salaries land in one cash book. RollCall works out the cost of cloth sold, the month's profit, and who still owes whom.</p>
  </div>
  <div class="sc" data-k="3" id="ledgerSc" style="top:31%;right:clamp(40px,5vw,64px);width:min(580px,52%)">
    <div class="scard" style="padding:0">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px"><span style="font-weight:500;font-size:15px">December cash book</span><div class="tabs"><span class="on">ALL</span><span>DUES</span><span>P&amp;L</span></div></div>
      <div id="rows"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;padding:16px 20px;border-top:1px solid rgba(255,255,255,.05)"><span class="mono" style="font-size:10px;letter-spacing:.12em;color:rgba(255,255,255,.4)">NET CASH THIS WEEK · CSV FOR TALLY</span><span class="big" style="margin:0;font-size:30px" id="net">₹0</span></div>
    </div>
  </div>
  <!-- 4 marketplaces -->
  <div class="sc" data-k="4" style="top:clamp(110px,15vh,160px);max-width:440px">
    <p class="eye mono"><b></b>04 / Marketplaces</p>
    <h2>One stock for<br>every place<br><span>you sell.</span></h2>
    <p class="lede" style="max-width:340px">Amazon, Flipkart and Meesho reports come in with one upload and take meters off the right rack. Returns go back on the shelf, and customer queries stay tied to the cloth they were about.</p>
  </div>
  <!-- 5 start -->
  <div class="sc" data-k="5" id="startSc" style="top:28%;right:clamp(40px,5vw,64px);width:min(560px,48%);text-align:right">
    <p class="eye mono" style="justify-content:flex-end"><b></b>05 / Get started</p>
    <h2>Your first bill,<br><span>in five minutes.</span></h2>
    <p class="lede" style="margin-left:auto">Upload one packing list or type one handwritten bill, roll by roll. The demo already holds two months of sample rolls, sales and cash.</p>
    <div class="cta" style="justify-content:flex-end"><a class="sbtn g" href="/login">Open the demo ↗</a><a class="sbtn" href="#features">See features</a></div>
  </div>
</div></div>
</section>

<div class="ticks" aria-hidden="true" id="ticks"><i></i><i></i><i></i><i></i><i></i><i></i></div>
<div id="progress" aria-hidden="true"></div>

<section id="after">
  <div class="in" style="height:auto;padding-top:96px" id="features">
    <p class="eye mono"><b></b>Features</p>
    <h2 style="font-size:clamp(34px,4.4vw,56px)">Everything your shop<br><span>keeps in registers today.</span></h2>
    <div class="grid6" id="feat"></div>
    <div class="end">
      <div><h2 style="font-size:clamp(28px,3.4vw,44px);margin:0">Try it with sample stock.</h2><p class="small" style="margin:10px 0 0">Owner: owner@demo.in / owner123 · Staff: staff@demo.in / staff123</p></div>
      <a class="sbtn g" href="/login">Open the demo ↗</a>
    </div>
    <p class="small" style="padding-bottom:40px">Sample data only: mill names, roll numbers and amounts on this page are made up.</p>
  </div>
</section>
<div id="msg">Loading the 3D scene…</div>`;
