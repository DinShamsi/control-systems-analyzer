import React, { useState, useMemo, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, ScatterChart, Scatter, ZAxis, ReferenceLine } from 'recharts';
import { Settings, Activity, Plus, Minus, RefreshCw, BarChart2, Printer, Code, Check, Info, RotateCcw, Book, X, GraduationCap } from 'lucide-react';
import 'katex/dist/katex.min.css';
import Latex from 'react-latex-next';

// --- Math & Control Systems Engine ---

class Complex {
  constructor(re, im = 0) {
    this.re = re;
    this.im = im;
  }
  add(c) { return new Complex(this.re + c.re, this.im + c.im); }
  sub(c) { return new Complex(this.re - c.re, this.im - c.im); }
  mul(c) { return new Complex(this.re * c.re - this.im * c.im, this.re * c.im + this.im * c.re); }
  div(c) {
    const den = c.re * c.re + c.im * c.im;
    if (den === 0) return new Complex(Infinity, Infinity);
    return new Complex((this.re * c.re + this.im * c.im) / den, (this.im * c.re - this.re * c.im) / den);
  }
  abs() { return Math.sqrt(this.re * this.re + this.im * this.im); }
  arg() { return Math.atan2(this.im, this.re); }
}

const trimPoly = (p) => {
  let res = [...p];
  while (res.length > 1 && Math.abs(res[0]) < 1e-10) res.shift();
  return res;
};

const polyMul = (p1, p2) => {
  if (p1.length === 0 || p2.length === 0) return [0];
  let res = Array(p1.length + p2.length - 1).fill(0);
  for (let i = 0; i < p1.length; i++) {
    for (let j = 0; j < p2.length; j++) {
      res[i + j] += p1[i] * p2[j];
    }
  }
  return trimPoly(res);
};

const polyAdd = (p1, p2) => {
  const len = Math.max(p1.length, p2.length);
  let res = Array(len).fill(0);
  for (let i = 0; i < p1.length; i++) res[len - p1.length + i] += p1[i];
  for (let i = 0; i < p2.length; i++) res[len - p2.length + i] += p2[i];
  return trimPoly(res);
};

const polyEval = (p, z) => {
  let res = new Complex(p[0], 0);
  for (let i = 1; i < p.length; i++) {
    res = res.mul(z).add(new Complex(p[i], 0));
  }
  return res;
};

// Durand-Kerner method for finding polynomial roots
const findRoots = (coeffs) => {
  let c = trimPoly(coeffs);
  if (c.length <= 1) return [];
  const degree = c.length - 1;
  const a_n = c[0];
  const normC = c.map(coef => coef / a_n);
  
  let roots = [];
  const radius = 1.0; 
  for (let i = 0; i < degree; i++) {
    const angle = (i * 2 * Math.PI) / degree + 0.1;
    roots.push(new Complex(radius * Math.cos(angle), radius * Math.sin(angle)));
  }

  for (let iter = 0; iter < 100; iter++) {
    let maxDiff = 0;
    for (let i = 0; i < degree; i++) {
      let P_r = polyEval(normC, roots[i]);
      let den = new Complex(1, 0);
      for (let j = 0; j < degree; j++) {
        if (i !== j) den = den.mul(roots[i].sub(roots[j]));
      }
      let diff = P_r.div(den);
      roots[i] = roots[i].sub(diff);
      maxDiff = Math.max(maxDiff, diff.abs());
    }
    if (maxDiff < 1e-7) break;
  }
  return roots;
};

const formatPoly = (coeffs) => {
  let c = trimPoly(coeffs);
  if (c.length === 0) return <span>0</span>;
  if (c.length === 1) return <span>{c[0].toFixed(2).replace(/\.00$/, '')}</span>;
  
  const degree = c.length - 1;
  let elements = [];
  for (let i = 0; i <= degree; i++) {
    const val = c[i];
    if (Math.abs(val) < 1e-10) continue;
    const power = degree - i;
    
    let termStr = '';
    if (i > 0 && val > 0) termStr += ' + ';
    else if (val < 0) termStr += i === 0 ? '-' : ' - ';
    
    const absVal = Math.abs(val);
    if (absVal !== 1 || power === 0) {
        termStr += absVal.toFixed(2).replace(/\.00$/, '');
    }
    
    elements.push(<span key={i}>{termStr}{power > 0 && 's'}{power > 1 && <sup>{power}</sup>}</span>);
  }
  return elements.length > 0 ? elements : <span>0</span>;
};

const InfoTooltip = ({ text }) => (
  <div className="relative group inline-block mr-1 align-middle">
    <Info className="w-4 h-4 text-slate-400 hover:text-blue-500 cursor-help" />
    <div className="absolute bottom-full right-1/2 translate-x-1/2 mb-2 w-48 p-2 bg-slate-800 text-white text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 text-center leading-relaxed">
      {text}
      <div className="absolute top-full right-1/2 translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
    </div>
  </div>
);

// Simulation state space (Observable Canonical Form)
const simulateTimeResponse = (num, den, inputType, tEnd = 20, dt = 0.05) => {
  const n = den.length - 1;
  const m = num.length - 1;
  
  if (m > n || n === 0) {
    if (n === 0 && m === 0) {
      if (inputType === 'impulse') {
        return {
          data: [
            { t: 0, y: num[0]/den[0], u: 1 }, 
            { t: tEnd, y: 0, u: 0 }
          ],
          isUnstable: false
        };
      }
      return {
        data: [
          { t: 0, y: num[0]/den[0], u: inputType === 'step' ? 1 : 0 }, 
          { t: tEnd, y: num[0]/den[0], u: inputType === 'step' ? 1 : inputType === 'ramp' ? tEnd : 0.5 * tEnd * tEnd }
        ],
        isUnstable: false
      };
    }
    return { data: [], isUnstable: false }; // Improper system or pure gain
  }

  let paddedNum = Array(n + 1).fill(0);
  for (let i = 0; i <= m; i++) paddedNum[n - m + i] = num[i];

  const a = den.map(x => x / den[0]);
  const b = paddedNum.map(x => x / den[0]);
  
  const d = b[0];
  let b_prime = [];
  for (let i = 1; i <= n; i++) b_prime.push(b[i] - d * a[i]);

  const calcDx = (x, u) => {
    let dx = Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      dx[i] = -a[i + 1] * x[0] + (i < n - 1 ? x[i + 1] : 0) + b_prime[i] * u;
    }
    return dx;
  };

  let x = inputType === 'impulse' ? [...b_prime] : Array(n).fill(0);
  let data = [];
  let isUnstable = false;

  for (let step = 0; step * dt <= tEnd; step++) {
    let t = step * dt;
    let u = 0;
    let displayU = 0;
    if (inputType === 'step') { u = 1; displayU = 1; }
    else if (inputType === 'ramp') { u = t; displayU = t; }
    else if (inputType === 'parabolic') { u = 0.5 * t * t; displayU = 0.5 * t * t; }
    else if (inputType === 'impulse') { u = 0; displayU = step === 0 ? 1 : 0; }

    const y = (n > 0 ? x[0] : 0) + (inputType === 'impulse' ? 0 : d * u);
    
    if (Math.abs(y) > 1e6) {
      isUnstable = true;
      break;
    }
    
    data.push({ t: parseFloat(t.toFixed(2)), y: y, u: displayU });
    
    if (n === 0) continue;

    // RK4
    const k1 = calcDx(x, u);
    const k2 = calcDx(x.map((xi, i) => xi + 0.5 * dt * k1[i]), u);
    const k3 = calcDx(x.map((xi, i) => xi + 0.5 * dt * k2[i]), u);
    const k4 = calcDx(x.map((xi, i) => xi + dt * k3[i]), u);

    for (let i = 0; i < n; i++) {
      x[i] = x[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
  }
  return { data, isUnstable };
};

export default function App() {
  // Transfer Function States: { num: [], den: [] }
  const [C, setC] = useState({ num: [1], den: [1] });
  const [P, setP] = useState({ num: [1], den: [1, 2, 1] }); // 1 / (s^2 + 2s + 1)
  const [H, setH] = useState({ num: [1], den: [1] });
  const [K, setK] = useState(1); // הגבר גלובלי K משתנה
  
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('poly'); // 'poly' or 'zpk'
  const [activeBlock, setActiveBlock] = useState(null); // 'C', 'P', or 'H'
  const [inputType, setInputType] = useState('step'); 
  const [responseType, setResponseType] = useState('tracking'); // 'tracking' or 'disturbance'
  const [disturbanceType, setDisturbanceType] = useState('input'); // 'input' or 'output'
  const [dinMag, setDinMag] = useState(1);
  const [doutMag, setDoutMag] = useState(1);
  const [disableDisturbances, setDisableDisturbances] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  
  const [academyMode, setAcademyMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerContent, setDrawerContent] = useState('');

  const [editTf, setEditTf] = useState({ num: ['', '', '', '', '', ''], den: ['', '', '', '', '', ''] });
  const [editZpk, setEditZpk] = useState({ z: '', p: '', k: '1' });
  const [pidParams, setPidParams] = useState({ kp: 1, ki: 0, kd: 0 });

  // Live Preview for Modal
  const previewTf = useMemo(() => {
    if (modalMode === 'poly') {
      const parseArr = (arr) => {
        let res = arr.map(x => (x === '' || isNaN(x) ? 0 : parseFloat(x)));
        while (res.length > 1 && res[0] === 0) res.shift();
        return res;
      };
      let den = parseArr(editTf.den);
      if (den.length === 1 && den[0] === 0) den = [1];
      return { num: parseArr(editTf.num), den };
    } else {
      const parseRootsStr = (str) => {
        if (!str || !str.trim()) return [];
        return str.split(',').map(s => parseFloat(s.trim())).filter(n => !isNaN(n));
      };
      const zRoots = parseRootsStr(editZpk.z);
      const pRoots = parseRootsStr(editZpk.p);
      let kVal = parseFloat(editZpk.k);
      if (isNaN(kVal) || kVal === 0) kVal = 1;

      let num = [kVal];
      zRoots.forEach(r => { num = polyMul(num, [1, -r]); });
      let den = [1];
      pRoots.forEach(r => { den = polyMul(den, [1, -r]); });
      return { num, den };
    }
  }, [modalMode, editTf, editZpk]);

  // Base Open Loop without K (for Root Locus base)
  const baseOL = useMemo(() => {
    return {
      num: polyMul(polyMul(C.num, P.num), H.num),
      den: polyMul(polyMul(C.den, P.den), H.den)
    };
  }, [C, P, H]);

  // Open Loop L(s) = K * C * P * H
  const OL = useMemo(() => {
    return { num: polyMul([K], baseOL.num), den: baseOL.den };
  }, [baseOL, K]);

  // Base Forward Path without K
  const baseG = useMemo(() => {
    return { num: polyMul(C.num, P.num), den: polyMul(C.den, P.den) };
  }, [C, P]);

  // Forward Path G(s) = K * C * P
  const G = useMemo(() => {
    return { num: polyMul([K], baseG.num), den: baseG.den };
  }, [baseG, K]);

  // Closed Loop T(s) = (C * P) / (1 + C * P * H) = (N_g * D_h) / (D_g * D_h + N_g * N_h)
  const CL = useMemo(() => {
    const num = polyMul(G.num, H.den);
    const den = polyAdd(OL.den, OL.num);
    return { num, den };
  }, [G, H, OL]);

  // Disturbance Transfer Function Td(s) = P(s) / (1 + K*C(s)*P(s)*H(s))
  // Td.num = P.num * C.den * H.den
  // Td.den = CL.den
  const Td = useMemo(() => {
    const num = polyMul(polyMul(P.num, C.den), H.den);
    const den = CL.den;
    return { num, den };
  }, [P, C, H, CL]);

  // Output Disturbance Transfer Function Td_out(s) = 1 / (1 + K*C(s)*P(s)*H(s))
  const Td_out = useMemo(() => {
    const num = polyMul(polyMul(C.den, P.den), H.den);
    const den = CL.den;
    return { num, den };
  }, [C, P, H, CL]);

  const clRoots = useMemo(() => findRoots(CL.den).map(r => ({ re: Number(r.re.toFixed(4)), im: Number(r.im.toFixed(4)) })), [CL]);
  const clZeros = useMemo(() => findRoots(CL.num).map(r => ({ re: Number(r.re.toFixed(4)), im: Number(r.im.toFixed(4)) })), [CL]);
  const olRoots = useMemo(() => findRoots(baseOL.den).map(r => ({ re: Number(r.re.toFixed(4)), im: Number(r.im.toFixed(4)) })), [baseOL]);
  const olZeros = useMemo(() => findRoots(baseOL.num).map(r => ({ re: Number(r.re.toFixed(4)), im: Number(r.im.toFixed(4)) })), [baseOL]);

  const isStable = useMemo(() => {
    return clRoots.every(r => r.re < 0) && clRoots.length > 0;
  }, [clRoots]);

  // Dominant Poles Analysis (Zeta and Wn)
  const dominantDynamics = useMemo(() => {
    if (!isStable || clRoots.length === 0) return { zeta: 'N/A', wn: 'N/A' };
    
    let dominantRoot = clRoots[0];
    for (let i = 1; i < clRoots.length; i++) {
      if (clRoots[i].re > dominantRoot.re) {
        dominantRoot = clRoots[i];
      }
    }

    const sigma = Math.abs(dominantRoot.re);
    const wd = Math.abs(dominantRoot.im);

    if (wd < 1e-5) {
      return { zeta: '≥ 1.00', wn: sigma.toFixed(2) + ' rad/s' };
    }

    const wn = Math.sqrt(sigma * sigma + wd * wd);
    const zeta = sigma / wn;
    return { zeta: zeta.toFixed(3), wn: wn.toFixed(2) + ' rad/s' };
  }, [clRoots, isStable]);

  // Time Response Analysis
  const timeAnalysis = useMemo(() => {
    let mag = 1;
    if (responseType === 'disturbance') {
      mag = disableDisturbances ? 0 : (disturbanceType === 'input' ? dinMag : doutMag);
    }
    
    const activeTF = responseType === 'tracking' ? CL : (disturbanceType === 'input' ? Td : Td_out);
    const numToSim = responseType === 'disturbance' ? activeTF.num.map(c => c * mag) : activeTF.num;

    const { data, isUnstable } = simulateTimeResponse(numToSim, activeTF.den, inputType, 20, 0.05);
    if (isUnstable || data.length === 0) return { data, OS: 'לא יציב', Ts: 'N/A', ess: 'N/A', yss: 0, trackingError: 'לא יציב' };
    
    const lastData = data[data.length - 1];
    const trackingError = responseType === 'tracking' ? (lastData.u - lastData.y).toFixed(3) : lastData.y.toFixed(3);

    if (inputType !== 'step') {
       return { data, OS: 'N/A', Ts: 'N/A', ess: 'N/A', yss: 'N/A', trackingError };
    }

    const yss = (numToSim[numToSim.length - 1] || 0) / (activeTF.den[activeTF.den.length - 1] || 1e-10);
    const maxVal = Math.max(...data.map(d => d.y));
    
    let OS = 0;
    if (yss !== 0 && maxVal > yss) {
      OS = ((maxVal - yss) / Math.abs(yss)) * 100;
    }
    
    let Ts = 0;
    for (let i = data.length - 1; i >= 0; i--) {
      if (Math.abs(data[i].y - yss) > 0.02 * Math.abs(yss)) {
        Ts = data[i].t;
        break;
      }
    }
    if (Ts === 0 && Math.abs(data[0].y - yss) > 0.02 && Math.abs(yss) > 1e-6) Ts = 20;

    let ess = 'N/A';
    if (responseType === 'tracking') {
      ess = (1 - yss).toFixed(3);
    } else {
      ess = Math.abs(yss) < 1e-6 ? '0.000' : yss.toFixed(3);
    }

    return { 
      data, 
      OS: Math.max(0, OS).toFixed(1) + '%', 
      Ts: (Ts || 0).toFixed(2) + 's', 
      ess, 
      yss: Math.abs(yss) < 1e-6 ? 0 : yss, 
      trackingError 
    };
  }, [CL, Td, Td_out, responseType, disturbanceType, inputType, dinMag, doutMag, disableDisturbances]);

  // Bode Plot Data
  const bodeData = useMemo(() => {
    let data = [];
    for (let step = -40; step <= 60; step++) {
      const i = step / 20;
      const w = Math.pow(10, i);
      const jw = new Complex(0, w);
      const numEval = polyEval(OL.num, jw);
      const denEval = polyEval(OL.den, jw);
      const val = numEval.div(denEval);
      
      const mag = 20 * Math.log10(val.abs());
      let phase = val.arg() * (180 / Math.PI);
      
      data.push({ w, mag, phase, wLog: i });
    }
    return data;
  }, [OL]);

  const stabilityMargins = useMemo(() => {
    let w_cp = null;
    let gm = null;
    let w_cg = null;
    let pm = null;

    let prevMagLog = null;
    let prevPhaseUnwrapped = null;
    let prevW = null;
    let prevRawPhase = null;
    let phaseOffset = 0;

    for (let step = -400; step <= 800; step++) {
      const i = step / 200;
      const w = Math.pow(10, i);
      const jw = new Complex(0, w);
      const denEval = polyEval(OL.den, jw);
      if(denEval.abs() < 1e-10) continue;

      const val = polyEval(OL.num, jw).div(denEval);
      if(val.abs() === 0) continue;

      const magDb = 20 * Math.log10(val.abs());
      let rawPhase = val.arg() * (180 / Math.PI);
      
      if (prevRawPhase !== null) {
        let diff = rawPhase - prevRawPhase;
        if (diff > 180) phaseOffset -= 360;
        else if (diff < -180) phaseOffset += 360;
      }
      prevRawPhase = rawPhase;
      let phaseUnwrapped = rawPhase + phaseOffset;

      if (prevMagLog !== null) {
        if ((prevMagLog >= 0 && magDb < 0) || (prevMagLog < 0 && magDb >= 0)) {
          let fraction = prevMagLog / (Math.abs(prevMagLog - magDb) || 1e-10);
          w_cg = prevW + fraction * (w - prevW);
          let phaseAtCross = prevPhaseUnwrapped + fraction * (phaseUnwrapped - prevPhaseUnwrapped);
          let rawPm = phaseAtCross - (-180);
          pm = ((rawPm % 360) + 360) % 360;
          if (pm > 180) pm -= 360;
        }

        if ((prevPhaseUnwrapped >= -180 && phaseUnwrapped < -180) || (prevPhaseUnwrapped < -180 && phaseUnwrapped >= -180)) {
           let fraction = (prevPhaseUnwrapped - (-180)) / (Math.abs(prevPhaseUnwrapped - phaseUnwrapped) || 1e-10);
           w_cp = prevW + fraction * (w - prevW);
           let magAtCross = prevMagLog + fraction * (magDb - prevMagLog);
           gm = 0 - magAtCross;
        }
      }
      prevMagLog = magDb;
      prevPhaseUnwrapped = phaseUnwrapped;
      prevW = w;
    }

    return { 
      w_cg: w_cg ? w_cg.toFixed(2) : 'N/A', 
      pm: pm !== null ? pm.toFixed(1) : '∞', 
      w_cp: w_cp ? w_cp.toFixed(2) : 'N/A', 
      gm: gm !== null ? gm.toFixed(1) : '∞' 
    };
  }, [OL]);

  const routhArray = useMemo(() => {
    const ce = trimPoly(CL.den);
    if (ce.length === 0) return { matrix: [], signChanges: 0, degree: 0 };
    const degree = ce.length - 1;
    let matrix = [];
    
    let row0 = [];
    let row1 = [];
    for (let i = 0; i < ce.length; i++) {
      if (i % 2 === 0) row0.push(ce[i]);
      else row1.push(ce[i]);
    }
    
    while (row0.length > row1.length) row1.push(0);
    
    matrix.push(row0);
    if (degree >= 1) {
      matrix.push(row1);
    }
    
    const epsilon = 1e-6;
    for (let i = 2; i <= degree; i++) {
        let prevRow = matrix[i-1];
        let prevPrevRow = matrix[i-2];
        let newRow = [];
        
        let firstElem = prevRow[0];
        if (Math.abs(firstElem) < 1e-10) firstElem = epsilon;
        
        for (let j = 0; j < prevRow.length - 1; j++) {
            let val = (firstElem * prevPrevRow[j+1] - prevPrevRow[0] * prevRow[j+1]) / firstElem;
            newRow.push(val);
        }
        newRow.push(0);
        matrix.push(newRow);
    }
    
    let signChanges = 0;
    if (matrix.length > 0) {
      let sign = Math.sign(matrix[0][0]);
      for (let i = 1; i < matrix.length; i++) {
          let currentSign = Math.sign(matrix[i][0]);
          if (Math.abs(matrix[i][0]) < 1e-10) currentSign = Math.sign(epsilon);
          if (currentSign !== 0 && currentSign !== sign) {
              signChanges++;
              sign = currentSign;
          }
      }
    }
    return { matrix, signChanges, degree };
  }, [CL.den]);

  // Nyquist Plot Data
  const nyquistData = useMemo(() => {
    let data = [];
    for (let step = -50; step <= 150; step++) {
      const i = step / 50;
      const w = Math.pow(10, i);
      const valPositive = polyEval(OL.num, new Complex(0, w)).div(polyEval(OL.den, new Complex(0, w)));
      data.push({ 
        re: Number(valPositive.re.toFixed(4)), 
        im: Number(valPositive.im.toFixed(4)), 
        w: Number(w.toFixed(4)) 
      });
    }
    let mirrored = data.map(d => ({ re: d.re, im: -d.im, w: -d.w })).reverse();
    return [...mirrored, ...data];
  }, [OL]);

  const nyquistAnalysis = useMemo(() => {
    const P_CL_plus = clRoots.filter(r => r.re > 1e-6).length;
    const P_OL_plus = olRoots.filter(r => r.re > 1e-6).length;
    const N = P_CL_plus - P_OL_plus;
    return { N, P_OL_plus, P_CL_plus };
  }, [clRoots, olRoots]);

  // Root Locus Data
  const rootLocusData = useMemo(() => {
    let data = [];
    const kValues = [];
    for (let step = 0; step <= 40; step++) kValues.push(step / 20);
    for (let k = 2; k <= 50; k *= 1.1) kValues.push(k);

    kValues.forEach(k => {
      const knum = baseOL.num.map(x => x * k);
      const ce = polyAdd(baseOL.den, knum);
      const roots = findRoots(ce);
      roots.forEach((r, idx) => {
        data.push({ 
          re: Number(r.re.toFixed(4)), 
          im: Number(r.im.toFixed(4)), 
          k: Number(k.toFixed(4)), 
          branch: idx 
        });
      });
    });
    return data;
  }, [baseOL]);

  // UI Handlers
  const handleOpenModal = (blockStr) => {
    setActiveBlock(blockStr);
    const target = blockStr === 'C' ? C : blockStr === 'P' ? P : H;
    
    // Initialize Poly mode
    let newNum = Array(6).fill('');
    let newDen = Array(6).fill('');
    
    const numRev = [...target.num].reverse();
    const denRev = [...target.den].reverse();
    
    for (let i = 0; i < numRev.length; i++) newNum[5 - i] = numRev[i];
    for (let i = 0; i < denRev.length; i++) newDen[5 - i] = denRev[i];

    setEditTf({ num: newNum, den: newDen });
    
    // Initialize ZPK mode
    setEditZpk({ z: '', p: '', k: target.num[0] ? target.num[0].toString() : '1' });
    setModalMode('poly'); // default view
    setModalOpen(true);
  };

  const handleSaveModal = () => {
    if (activeBlock === 'C') setC(previewTf);
    else if (activeBlock === 'P') setP(previewTf);
    else if (activeBlock === 'H') setH(previewTf);
    
    setModalOpen(false);
  };

  const handlePidChange = (kp, ki, kd) => {
    setPidParams({ kp, ki, kd });
    
    let num;
    let den;
    
    if (ki === 0) {
      num = [kd, kp];
      den = [1];
    } else {
      num = [kd, kp, ki];
      den = [1, 0];
    }
    
    while(num.length > 1 && num[0] === 0) num.shift();
    if (num.length === 0) num = [0];

    setC({ num, den });
  };

  const handleResetSystem = () => {
    setC({ num: [1], den: [1] });
    setP({ num: [1], den: [1, 2, 1] });
    setH({ num: [1], den: [1] });
    setK(1);
    setInputType('step');
    setPidParams({ kp: 1, ki: 0, kd: 0 });
  };

  // Generate MATLAB Code
  const handleCopyMatlabCode = () => {
    const matlabCode = `% סקריפט MATLAB לניתוח מערכת הבקרה
% נוצר אוטומטית על ידי מערכת מעבדת בקרה

% 1. הגדרת פונקציות התמסורת (שימוש בפקודת tf)
C = tf([${C.num.join(' ')}], [${C.den.join(' ')}]);
P = tf([${P.num.join(' ')}], [${P.den.join(' ')}]);
H = tf([${H.num.join(' ')}], [${H.den.join(' ')}]);
K = ${K}; % הגבר המערכת

% 2. יצירת המערכת המלאה באמצעות חיבורי series ו- feedback
G = series(K * C, P);       % פונקציית התמסורת של הערוץ הישיר כולל הגבר
OL = series(G, H);      % חוג פתוח L(s) = K*C(s)P(s)H(s)
CL = feedback(G, H);    % חוג סגור T(s) = G(s) / (1 + L(s))

% 3. פתיחת חלון גרפים (Figure) עם 6 תתי-חלונות (Subplots)
figure('Name', 'ניתוח מערכת בקרה', 'NumberTitle', 'off');

% גרף 1: תגובת מדרגה - Step Response (חוג סגור)
subplot(2,3,1);
step(CL);
title('תגובת מדרגה (Step Response)');
grid on;

% גרף 2: דיאגרמת בודה ומרווחי יציבות - Margin (חוג פתוח)
subplot(2,3,2);
margin(OL);
title('עקומת בודה - עודף הגבר ומופע');
grid on;

% גרף 3: מקום גאומטרי של שורשים - Root Locus (חוג פתוח)
subplot(2,3,3);
rlocus(OL);
title('מג"ש (Root Locus)');
grid on;

% גרף 4: מפת קטבים ואפסים - Pole-Zero Map (חוג סגור)
subplot(2,3,4);
pzmap(CL);
title('מפת קטבים ואפסים (Pole-Zero Map)');
grid on;

% גרף 5: עקום ניקוויסט - Nyquist Diagram (חוג פתוח)
subplot(2,3,5);
nyquist(OL);
title('עקום ניקוויסט (Nyquist Diagram)');
grid on;

% גרף 6: תגובת הלם - Impulse Response (חוג סגור)
subplot(2,3,6);
impulse(CL);
title('תגובת הלם (Impulse Response)');
grid on;

% 4. הצגת שורשי הפולינום של החוג הסגור ב- Command Window
disp('=== קטבי המערכת בחוג סגור ===');
[numCL, denCL] = tfdata(CL, 'v');
roots(denCL)
`;

    const textArea = document.createElement("textarea");
    textArea.value = matlabCode;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy', err);
    }
    document.body.removeChild(textArea);
  };

  const TfDisplay = ({ tf }) => (
    <div className="flex flex-col items-center justify-center text-sm font-medium font-serif" dir="ltr">
      <div className="border-b border-black px-2 pb-1 text-center min-w-[20px]">{formatPoly(tf.num)}</div>
      <div className="px-2 pt-1 text-center min-w-[20px]">{formatPoly(tf.den)}</div>
    </div>
  );

  const renderDrawerContent = () => {
    if (drawerContent === 'TIME_RESPONSE') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">מאפיינים של תגובת מערכת מסדר שני</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-blue-700 mb-2">חריגת יתר (Overshoot):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$O.S.\\% = e^{\\frac{-\\pi\\zeta}{\\sqrt{1-\\zeta^2}}} \\cdot 100\\%$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">זמן התייצבות (Settling Time) ל-2%:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$t_{s(2\\%)} \\cong \\frac{4}{\\zeta\\omega_n} = \\frac{4}{|Re(P)|}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">זמן לשיא (Peak Time):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$t_p = \\frac{\\pi}{\\omega_d} = \\frac{\\pi}{\\omega_n\\sqrt{1-\\zeta^2}}$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
  
    if (drawerContent === 'STEADY_STATE') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">שגיאות מצב מתמיד עבור מערכת עם משוב יחידה</h3>
             <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-emerald-700 mb-2">עבור מערכת מסוג 0 (Type-0) וכניסת מדרגה:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$e_{ss} = \\frac{1}{1+K_p} \\quad , \\quad K_p = \\lim_{s \\to 0} G(s)$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-emerald-700 mb-2">עבור מערכת מסוג 1 (Type-1) וכניסת ריצה:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$e_{ss} = \\frac{1}{K_v} \\quad , \\quad K_v = \\lim_{s \\to 0} sG(s)$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-emerald-700 mb-2">עבור מערכת מסוג 2 (Type-2) וכניסת תאוצה:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$e_{ss} = \\frac{1}{K_a} \\quad , \\quad K_a = \\lim_{s \\to 0} s^2G(s)$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
  
    if (drawerContent === 'STABILITY') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">קריטריון Routh-Hurwitz ליציבות</h3>
            <div className="bg-slate-50 p-6 rounded-lg border border-slate-200 text-slate-800 leading-relaxed text-justify">
               שורשי הפולינום <Latex>{`$P(s)$`}</Latex> יהיו ב- <strong className="text-blue-600 font-bold">L.H.P</strong> (חצי המישור השמאלי) 
               רק אם כל האיברים שבעמודת ראוט הינם חיוביים ממש. 
               <br/><br/>
               מספר השורשים הנמצאים ב- <strong className="text-red-600 font-bold">R.H.P</strong> שווה למספר חילופי הסימן של המקדמים בעמודת ראוט 
               (חילוף סימן נחשב כל מעבר מסימן <Latex>{`'-'`}</Latex> לסימן <Latex>{`'+'`}</Latex> וכל מעבר מסימן <Latex>{`'+'`}</Latex> לסימן <Latex>{`'-'`}</Latex>).
            </div>
          </div>
        </div>
      );
    }
    
    if (drawerContent === 'FREQUENCY_MARGINS') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">מרווחי יציבות במישור התדר</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-purple-700 mb-2">עודף פאזה:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$PM = \\angle G(j\\omega_{co}) - (-180^\\circ)$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-purple-700 mb-2">עודף הגבר:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$GM = 0 - 20\\log(|G(j\\omega_1)|)$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
    
    if (drawerContent === 'NYQUIST') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">משפט היציבות של נייקויסט</h3>
            <div className="bg-slate-50 p-6 rounded-lg border border-slate-200 text-slate-800 leading-relaxed text-justify mb-6">
              מספר ההקפות N בכיוון השעון, סביב הנקודה (-1+j0) של העתקת פונקצית התמסורת בחוג פתוח, שווה להפרש בין מספר הקטבים הלא יציבים של החוג הסגור, למספר הקטבים הלא יציבים של החוג הפתוח!
            </div>
            <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg mb-6" dir="ltr">
              <Latex>{`$$P_{CL}^+ = N + P_{OL}^+$$`}</Latex>
            </div>
            <div className="space-y-4 text-sm text-slate-700 bg-blue-50/50 p-4 rounded-lg">
              <p><strong className="text-red-700 font-bold font-serif text-base" dir="ltr">P_CL+</strong> : מספר הקטבים של החוג הסגור בחצי הימני של מישור לפלס.</p>
              <p><strong className="text-blue-700 font-bold font-serif text-base" dir="ltr">P_OL+</strong> : מספר הקטבים של החוג הפתוח בחצי הימני של מישור לפלס.</p>
            </div>
          </div>
        </div>
      );
    }
    
    if (drawerContent === 'TRANSFER_FUNCTIONS') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">הגדרת מערכת במישור לפלס</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <p>פונקציית תמסורת (Transfer Function) היא היחס בין התמרת לפלס של המוצא לכניסה בהנחת תנאי התחלה אפסיים.</p>
              <div>
                <strong className="block text-blue-700 mb-2">ייצוג TF:</strong>
                <p className="mb-2">הגדרה ע"פ מקדמי פולינום המונה והמכנה.</p>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G(s) = \\frac{num(s)}{den(s)}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">ייצוג ZPK:</strong>
                <p className="mb-2">הגדרה ע"י ציון מפורש של האפסים (Zeros), הקטבים (Poles) וההגבר (Gain).</p>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G(s) = \\frac{K(s-z_1)(s-z_2)...}{(s-p_1)(s-p_2)...}$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (drawerContent === 'GAIN_K') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">הגבר המערכת והשפעתו</h3>
            <div className="space-y-4 text-slate-800 leading-relaxed">
              <p>פרמטר <strong dir="ltr">K</strong> משנה את הגבר החוג הפתוח.</p>
              <p>ככל ש-<strong dir="ltr">K</strong> גדל, קטבי החוג הסגור נעים לאורך מסלולי המג"ש מהקטבים לכיוון האפסים (או לאינסוף).</p>
              <p>שינוי <strong dir="ltr">K</strong> משפיע ישירות על היציבות ועל שגיאת המצב המתמיד.</p>
            </div>
          </div>
        </div>
      );
    }

    if (drawerContent === 'INPUT_TYPES') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">אותות כניסה קלאסיים</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-blue-700 mb-2">כניסת מדרגה (Step):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner flex items-center justify-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$r(t)=1 \\Rightarrow R(s)=\\frac{1}{s}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">כניסת ריצה/שיפוע (Ramp):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner flex items-center justify-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$r(t)=t \\Rightarrow R(s)=\\frac{1}{s^2}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">כניסת תאוצה/פרבולה (Acceleration):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner flex items-center justify-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$r(t)=\\frac{1}{2}t^2 \\Rightarrow R(s)=\\frac{1}{s^3}$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (drawerContent === 'ROOT_LOCUS') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">חוקי שירטוט המג"ש</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <p>המג"ש הוא שירטוט כל המיקומים האפשריים של קטבי החוג הסגור עבור <span dir="ltr"><Latex>{`$$0 \\le K < \\infty$$`}</Latex></span>.</p>
              <div>
                <strong className="block text-blue-700 mb-2">נקודת מפגש האסימפטוטות (<span dir="ltr"><Latex>{"$\\sigma_0$"}</Latex></span>):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner flex items-center justify-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$\\sigma_0 = \\frac{\\sum Re(P_i) - \\sum Re(Z_j)}{n-m}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">זוויות האסימפטוטות (<span dir="ltr"><Latex>{"$\\alpha$"}</Latex></span>):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner flex items-center justify-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$\\alpha = \\frac{(2k+1)180^\\circ}{n-m}$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (drawerContent === 'BODE_PLOT') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">עקומי בודה (Bode Plots)</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-emerald-700 mb-2">עקום ההגבר:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner font-serif text-center text-lg" dir="ltr">
                  <Latex>{`$$AR_{dB} = 20\\log_{10}|G(j\\omega)|$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-emerald-700 mb-2">עקום הפאזה:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner font-serif text-center text-lg" dir="ltr">
                  <Latex>{`$$\\phi = \\angle G(j\\omega)$$`}</Latex>
                </div>
              </div>
              <p>תדר חציית ההגבר (<span dir="ltr"><Latex>{"$\\omega_{co}$"}</Latex></span>): התדר בו ההגבר הוא 1 (0dB).</p>
            </div>
          </div>
        </div>
      );
    }

    if (drawerContent === 'SYSTEM_CHARS') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">מאפייני מערכת מסדר גבוה</h3>
            <div className="space-y-4 text-slate-800 leading-relaxed">
              <p><strong className="text-blue-700">קטבים דומיננטיים (Dominant Poles):</strong> הקטבים הקרובים ביותר לציר המדומה, המכתיבים את אופי התגובה.</p>
              <p><strong className="text-blue-700">תדר טבעי (<span dir="ltr"><Latex>{"$\\omega_n$"}</Latex></span>):</strong> התדר בו המערכת הייתה מתנודדת ללא ריסון.</p>
              <p><strong className="text-blue-700">יחס ריסון (<span dir="ltr"><Latex>{"$\\zeta$"}</Latex></span>):</strong> קובע אם המערכת בתת-ריסון (<span dir="ltr" className="inline-block"><Latex>{"$0<\\zeta<1$"}</Latex></span>), ריסון קריטי (<span dir="ltr" className="inline-block"><Latex>{"$\\zeta=1$"}</Latex></span>) או ריסון יתר (<span dir="ltr" className="inline-block"><Latex>{"$\\zeta>1$"}</Latex></span>).</p>
            </div>
          </div>
        </div>
      );
    }
    
    if (drawerContent === 'PID_CONTROLLERS') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">בקרי PID</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <div>
                <strong className="block text-blue-700 mb-2">בקר פרופורציונלי (P):</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G_c(s) = K_p$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">בקר פרופורציונלי-אינטגרלי (PI) - מבטל שגיאת מצב מתמיד:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G_c(s) = K_p + \\frac{K_I}{s}$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">בקר פרופורציונלי-דיפרנציאלי (PD) - משפר זמני תגובה וריסון:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G_c(s) = K_p + K_D s$$`}</Latex>
                </div>
              </div>
              <div>
                <strong className="block text-blue-700 mb-2">בקר PID מלא:</strong>
                <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                  <Latex>{`$$G_c(s) = K_p + \\frac{K_I}{s} + K_D s$$`}</Latex>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }
    
    if (drawerContent === 'DISTURBANCE') {
      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-4 border-b pb-2">דיכוי הפרעות (Disturbance Rejection)</h3>
            <div className="space-y-6 text-slate-800 leading-relaxed">
              <p>
                פונקציית התמסורת מהפרעה ליציאה מתארת כיצד הפרעות חיצוניות (D) משפיעות על היציאה (Y), כאשר כניסת הייחוס R=0. קיימים שני סוגים מרכזיים של הפרעות:
              </p>
              <ul className="list-disc list-inside space-y-2 mt-2">
                <li><strong>הפרעת כניסה (Input Disturbance):</strong> מייצגת עומס פיזיקלי הפועל על המערכת יחד עם אות הבקרה (למשל, שיפוע כביש הפועל על רכב).</li>
                <li><strong>הפרעת יציאה (Output Disturbance):</strong> מייצגת שינוי ישיר במוצא או רעש מדידה שלא עובר דרך הדינמיקה של המערכת.</li>
              </ul>
              <div className="bg-slate-50 p-4 rounded-lg shadow-inner overflow-x-auto text-center font-serif text-lg" dir="ltr">
                <Latex>{`$$T_{d,in}(s) = \\frac{P(s)}{1 + K \\cdot C(s)P(s)H(s)}$$`}</Latex>
                <div className="my-4 border-b border-slate-200 w-1/2 mx-auto"></div>
                <Latex>{`$$T_{d,out}(s) = \\frac{1}{1 + K \\cdot C(s)P(s)H(s)}$$`}</Latex>
              </div>
              <p>
                המטרה בבקרת תהליכים היא למזער את השפעת ההפרעה. בקר המכיל פעולה אינטגרלית (I) מסוגל לאפס לחלוטין את שגיאת המצב המתמיד הנובעת מהפרעת מדרגה בכניסה לתהליך.
              </p>
            </div>
          </div>
        </div>
      );
    }
    
    return null;
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 print:bg-white text-slate-800 font-sans p-4 md:p-8 print:p-0 relative overflow-hidden">
      <div className="max-w-7xl mx-auto space-y-6 print:space-y-4 print:max-w-none">
        
        {/* Header */}
        <header className="sticky top-0 z-40 flex flex-col md:flex-row items-start md:items-center justify-between bg-white/95 backdrop-blur-sm p-4 rounded-xl shadow-sm border border-slate-200 print:static print:shadow-none print:border-b-2 print:rounded-none gap-4 transition-all">
          <div className="flex items-center gap-3">
            <Activity className="text-blue-600 w-8 h-8 print:text-black" />
            <h1 className="text-2xl font-bold text-slate-900">מעבדת מערכות בקרה - דוח ניתוח</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:gap-4">
            
            {/* Academy Mode Toggle */}
            <label className="flex items-center gap-2 cursor-pointer print:hidden select-none bg-purple-50 px-3 py-1.5 rounded-lg border border-purple-100 hover:bg-purple-100 transition-colors">
              <span className={`text-sm font-bold flex items-center gap-1.5 transition-colors ${academyMode ? 'text-purple-700' : 'text-slate-500'}`}>
                <GraduationCap className="w-5 h-5" />
                מצב אקדמיה
              </span>
              <div className={`relative w-10 h-5 rounded-full transition-colors ${academyMode ? 'bg-purple-600' : 'bg-slate-300'}`}>
                <div className={`absolute top-0.5 right-0.5 w-4 h-4 bg-white rounded-full shadow-md transform transition-transform ${academyMode ? '-translate-x-5' : 'translate-x-0'}`} />
              </div>
              <input type="checkbox" className="sr-only" checked={academyMode} onChange={(e) => setAcademyMode(e.target.checked)} />
            </label>

            <span className={`px-3 py-2 md:py-1.5 rounded-full flex gap-2 items-center text-sm font-medium print:border ${isStable ? 'bg-green-100 text-green-700 print:border-green-700' : 'bg-red-100 text-red-700 print:border-red-700'}`}>
              מערכת בחוג סגור: {isStable ? 'יציבה' : 'לא יציבה'}
              {academyMode && (
                <button onClick={() => { setDrawerContent('STABILITY'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-white/50 p-1 rounded-full cursor-pointer print:hidden" title="הצג חומר לימודי">
                  <Book className="w-4 h-4 text-purple-700" />
                </button>
              )}
            </span>
            <button 
              onClick={handleResetSystem}
              className="print:hidden flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-sm font-medium transition-colors"
              title="אפס מערכת לברירת מחדל"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">איפוס</span>
            </button>
            <button 
              onClick={handleCopyMatlabCode}
              className={`print:hidden flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${isCopied ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
            >
              {isCopied ? <Check className="w-4 h-4" /> : <Code className="w-4 h-4" />}
              {isCopied ? 'הקוד הועתק!' : 'העתק קוד MATLAB'}
            </button>
            <button 
              onClick={() => window.print()} 
              className="print:hidden flex items-center gap-2 px-4 py-2 bg-slate-800 text-white hover:bg-slate-700 rounded-lg text-sm font-medium transition-colors"
            >
              <Printer className="w-4 h-4" />
              ייצא ל-PDF / הדפס
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 print:gap-4">
          
          {/* Top Panel: Block Diagram & Controllers */}
          <div className="lg:col-span-4 grid grid-cols-1 md:grid-cols-4 gap-6 print:gap-4 print:block">
            
            {/* Block Diagram */}
            <div className="md:col-span-3 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:mb-4 flex flex-col justify-center overflow-x-auto overflow-y-hidden print:overflow-visible">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 w-full min-w-[760px]">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Settings className="w-5 h-5"/> תרשים מלבנים
                  {academyMode && (
                    <button onClick={() => { setDrawerContent('TRANSFER_FUNCTIONS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                      <Book className="w-4 h-4 text-purple-600" />
                    </button>
                  )}
                </h2>

                <div className="flex flex-col gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200 print:hidden text-sm relative z-20">
                  <div className="font-semibold text-slate-700 mb-1">הגדרות הפרעות</div>
                  <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                    <input type="checkbox" checked={disableDisturbances} onChange={e => setDisableDisturbances(e.target.checked)} className="cursor-pointer" />
                    <span>כיבוי הפרעות (d_in, d_out)</span>
                  </label>
                  <div className={`flex gap-4 transition-opacity ${disableDisturbances ? 'opacity-50 pointer-events-none' : ''}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs">d_in:</span>
                      <input type="number" className="w-16 p-1 border border-slate-300 rounded outline-none focus:border-blue-500 font-mono text-xs" value={dinMag} onChange={e => setDinMag(parseFloat(e.target.value)||0)} step="0.5" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs">d_out:</span>
                      <input type="number" className="w-16 p-1 border border-slate-300 rounded outline-none focus:border-blue-500 font-mono text-xs" value={doutMag} onChange={e => setDoutMag(parseFloat(e.target.value)||0)} step="0.5" />
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="relative flex items-center justify-center min-w-[760px] max-w-full h-[360px] mx-auto print:scale-90 print:origin-top" dir="ltr">
                {/* Reference Input */}
                <div className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center">
                  <span className="mr-2 font-bold text-blue-700">R(s)</span>
                  <div className="w-10 h-0.5 bg-blue-500 relative">
                     <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                  </div>
                </div>

                {/* Summing Junction R */}
                <div className="absolute left-[64px] top-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-blue-500 flex items-center justify-center bg-white z-10">
                  <span className="text-blue-500 font-bold text-lg leading-none">+</span>
                </div>

                {/* Arrow to C */}
                <div className="absolute left-[96px] top-1/2 -translate-y-1/2 w-10 h-0.5 bg-blue-500">
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                </div>

                {/* C(s) Block */}
                <button onClick={() => handleOpenModal('C')} className="absolute left-[136px] top-1/2 -translate-y-1/2 w-32 h-24 border-2 border-emerald-500 bg-emerald-50 hover:bg-emerald-100 rounded flex flex-col items-center justify-center transition-colors cursor-pointer group shadow-sm z-10">
                  <span className="text-xs font-bold text-emerald-700 mb-1">בקר C(s)</span>
                  <TfDisplay tf={C} />
                  <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity rounded"></div>
                </button>

                {(!disableDisturbances && dinMag !== 0) ? (
                  <>
                    {/* Arrow C to Summing D */}
                    <div className="absolute left-[264px] top-1/2 -translate-y-1/2 w-6 h-0.5 bg-blue-500">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                    </div>
    
                    {/* Disturbance Summing Junction */}
                    <div className="absolute left-[288px] top-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-blue-500 flex items-center justify-center bg-white z-10">
                      <span className="text-blue-500 font-bold text-lg leading-none">+</span>
                    </div>
    
                    {/* Disturbance Input d_in(s) */}
                    <div className="absolute left-[304px] top-[calc(50%-80px)] font-bold text-blue-700 -translate-x-1/2">
                      d_in(s)
                    </div>
                    <div className="absolute left-[304px] top-[calc(50%-60px)] w-0.5 h-[44px] bg-blue-500 -translate-x-1/2">
                      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-blue-500"></div>
                    </div>
                    <div className="absolute left-[312px] top-[calc(50%-24px)] text-blue-500 font-bold text-sm">+</div>
    
                    {/* Arrow Summing to P */}
                    <div className="absolute left-[320px] top-1/2 -translate-y-1/2 w-8 h-0.5 bg-blue-500">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                    </div>
                  </>
                ) : (
                  <div className="absolute left-[264px] top-1/2 -translate-y-1/2 w-[88px] h-0.5 bg-blue-500">
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                  </div>
                )}

                {/* P(s) Block */}
                <button onClick={() => handleOpenModal('P')} className="absolute left-[352px] top-1/2 -translate-y-1/2 w-48 h-28 border-2 border-indigo-500 bg-indigo-50 hover:bg-indigo-100 rounded flex flex-col items-center justify-center transition-colors cursor-pointer group shadow-sm z-10">
                  <span className="text-xs font-bold text-indigo-700 mb-1">מערכת P(s)</span>
                  <TfDisplay tf={P} />
                  <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity rounded"></div>
                </button>

                {(!disableDisturbances && doutMag !== 0) ? (
                  <>
                    {/* Arrow P to Output Summing */}
                    <div className="absolute left-[544px] top-1/2 -translate-y-1/2 w-8 h-0.5 bg-blue-500">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                    </div>
    
                    {/* Output Disturbance Summing Junction */}
                    <div className="absolute left-[568px] top-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-blue-500 flex items-center justify-center bg-white z-10">
                      <span className="text-blue-500 font-bold text-lg leading-none">+</span>
                    </div>
    
                    {/* Output Disturbance Input d_out(s) */}
                    <div className="absolute left-[584px] top-[calc(50%-80px)] font-bold text-blue-700 -translate-x-1/2 whitespace-nowrap">
                      d_out(s)
                    </div>
                    <div className="absolute left-[584px] top-[calc(50%-60px)] w-0.5 h-[44px] bg-blue-500 -translate-x-1/2">
                      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-blue-500"></div>
                    </div>
                    <div className="absolute left-[592px] top-[calc(50%-24px)] text-blue-500 font-bold text-sm">+</div>
    
                    {/* Arrow Output Summing to Output */}
                    <div className="absolute left-[600px] top-1/2 -translate-y-1/2 w-16 h-0.5 bg-blue-500">
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                    </div>
                  </>
                ) : (
                  <div className="absolute left-[544px] top-1/2 -translate-y-1/2 w-[120px] h-0.5 bg-blue-500">
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-l-[6px] border-l-blue-500 border-b-[4px] border-b-transparent"></div>
                  </div>
                )}

                {/* Output Y(s) */}
                <div className="absolute left-[676px] top-1/2 -translate-y-1/2 font-bold text-blue-700">
                  Y(s)
                </div>

                {/* Feedback Loop Pickoff */}
                <div className="absolute left-[636px] top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-blue-500"></div>

                {/* Feedback Path Lines Down */}
                <div className="absolute left-[636px] top-1/2 w-0.5 h-[128px] bg-blue-500"></div>
                
                {/* Feedback Path Horizontal to H */}
                <div className="absolute left-[480px] top-[calc(50%+128px)] w-[156px] h-0.5 bg-blue-500">
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-0 h-0 border-t-[4px] border-t-transparent border-r-[6px] border-r-blue-500 border-b-[4px] border-b-transparent"></div>
                </div>

                {/* H(s) Block */}
                <button onClick={() => handleOpenModal('H')} className="absolute left-[320px] top-[calc(50%+128px)] -translate-y-1/2 w-40 h-28 border-2 border-orange-500 bg-orange-50 hover:bg-orange-100 print:bg-white rounded flex flex-col items-center justify-center transition-colors cursor-pointer group shadow-sm z-10">
                   <span className="text-xs font-bold text-orange-700 mb-1">משוב H(s)</span>
                   <TfDisplay tf={H} />
                   <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity rounded print:hidden"></div>
                </button>

                {/* Arrow H to Sum (Horizontal) */}
                <div className="absolute left-[80px] top-[calc(50%+128px)] w-[240px] h-0.5 bg-blue-500"></div>
                
                {/* Arrow to Sum (Vertical Up) */}
                <div className="absolute left-[80px] top-1/2 w-0.5 h-[128px] bg-blue-500">
                    <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[6px] border-b-blue-500"></div>
                </div>
                
                {/* Minus Sign */}
                <div className="absolute left-[68px] top-[calc(50%+16px)] text-blue-500 font-bold text-lg">-</div>

              </div>
              
              {/* K Slider */}
              <div className="mt-8 flex flex-col md:flex-row items-center gap-4 bg-blue-50 p-4 rounded-lg border border-blue-200 print:hidden">
                <label className="font-bold text-blue-900 whitespace-nowrap flex items-center gap-2">
                  כוונן הגבר מערכת (K):
                  {academyMode && (
                    <button onClick={() => { setDrawerContent('GAIN_K'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                      <Book className="w-4 h-4 text-purple-600" />
                    </button>
                  )}
                </label>
                <input 
                  type="range" 
                  min="0" 
                  max="50" 
                  step="0.1" 
                  value={K} 
                  onChange={(e) => setK(parseFloat(e.target.value))}
                  className="w-full max-w-md cursor-pointer accent-blue-600"
                  dir="ltr"
                />
                <input 
                  type="number" 
                  value={K} 
                  onChange={(e) => setK(parseFloat(e.target.value) || 0)}
                  className="w-24 p-2 text-center border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none font-bold text-blue-900"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 print:hidden mt-6">
               <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                 <Settings className="w-5 h-5"/> תכן בקרים (PID Tuning)
                 {academyMode && (
                  <button onClick={() => { setDrawerContent('PID_CONTROLLERS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                    <Book className="w-4 h-4 text-purple-600" />
                  </button>
                 )}
               </h2>
               <p className="text-sm text-slate-500 mb-4">כוונן את מקדמי הבקר Kp, Ki, Kd בזמן אמת כדי לראות את השפעתם על המערכת:</p>
               <div className="space-y-4">
                 <div className="flex flex-col md:flex-row items-center gap-4">
                   <label className="font-bold text-blue-900 w-16">Kp (P):</label>
                   <input type="range" min="0" max="50" step="0.1" value={pidParams.kp} onChange={(e) => handlePidChange(parseFloat(e.target.value), pidParams.ki, pidParams.kd)} className="w-full md:flex-1 cursor-pointer accent-blue-600" dir="ltr" />
                   <input type="number" value={pidParams.kp} onChange={(e) => handlePidChange(parseFloat(e.target.value) || 0, pidParams.ki, pidParams.kd)} className="w-24 p-2 text-center border border-slate-300 rounded font-bold text-blue-900 outline-none focus:ring-2 focus:ring-blue-500" dir="ltr" />
                 </div>
                 <div className="flex flex-col md:flex-row items-center gap-4">
                   <label className="font-bold text-blue-900 w-16">Ki (I):</label>
                   <input type="range" min="0" max="50" step="0.1" value={pidParams.ki} onChange={(e) => handlePidChange(pidParams.kp, parseFloat(e.target.value), pidParams.kd)} className="w-full md:flex-1 cursor-pointer accent-blue-600" dir="ltr" />
                   <input type="number" value={pidParams.ki} onChange={(e) => handlePidChange(pidParams.kp, parseFloat(e.target.value) || 0, pidParams.kd)} className="w-24 p-2 text-center border border-slate-300 rounded font-bold text-blue-900 outline-none focus:ring-2 focus:ring-blue-500" dir="ltr" />
                 </div>
                 <div className="flex flex-col md:flex-row items-center gap-4">
                   <label className="font-bold text-blue-900 w-16">Kd (D):</label>
                   <input type="range" min="0" max="50" step="0.1" value={pidParams.kd} onChange={(e) => handlePidChange(pidParams.kp, pidParams.ki, parseFloat(e.target.value))} className="w-full md:flex-1 cursor-pointer accent-blue-600" dir="ltr" />
                   <input type="number" value={pidParams.kd} onChange={(e) => handlePidChange(pidParams.kp, pidParams.ki, parseFloat(e.target.value) || 0)} className="w-24 p-2 text-center border border-slate-300 rounded font-bold text-blue-900 outline-none focus:ring-2 focus:ring-blue-500" dir="ltr" />
                 </div>
                 <div className="text-center mt-2 font-serif text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200 overflow-x-auto" dir="ltr">
                   <Latex>{`$$C(s) = K_p + \\frac{K_i}{s} + K_d s = \\frac{K_d s^2 + K_p s + K_i}{s}$$`}</Latex>
                 </div>
               </div>
            </div>

          </div>

          {/* Dashboards Section */}
          
          {/* Time Domain Analysis */}
          <div className="lg:col-span-2 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold flex flex-col md:flex-row items-start md:items-center gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5"/> תגובת זמן
                  {academyMode && (
                    <button onClick={() => { setDrawerContent('TIME_RESPONSE'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                      <Book className="w-4 h-4 text-purple-600" />
                    </button>
                  )}
                </div>
                <div className="flex items-center bg-slate-100 rounded-lg p-1 mt-2 md:mt-0 mr-0 md:mr-4 border border-slate-200">
                  <button 
                    onClick={() => setResponseType('tracking')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${responseType === 'tracking' ? 'bg-white shadow-sm text-blue-700' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    מעקב R(s)
                  </button>
                  <div className="flex items-center">
                    <button 
                      onClick={() => setResponseType('disturbance')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${responseType === 'disturbance' ? 'bg-white shadow-sm text-red-600' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      הפרעה D(s)
                    </button>
                    {academyMode && responseType === 'disturbance' && (
                      <button onClick={() => { setDrawerContent('DISTURBANCE'); setDrawerOpen(true); }} className="ml-1 hover:scale-110 transition-transform" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                </div>
                {responseType === 'disturbance' && (
                  <div className="flex items-center ml-2 border border-slate-200 rounded-md bg-white text-sm mb-4 md:mb-0">
                    <select
                      value={disturbanceType}
                      onChange={(e) => setDisturbanceType(e.target.value)}
                      className="py-1 px-2 bg-transparent outline-none cursor-pointer text-slate-700"
                    >
                      <option value="input">הפרעת כניסה (d_in)</option>
                      <option value="output">הפרעת יציאה (d_out)</option>
                    </select>
                  </div>
                )}
              </h2>
              <div className="flex items-center gap-2">
                <select 
                  value={inputType} 
                  onChange={(e) => setInputType(e.target.value)}
                  className="border border-slate-300 rounded-md py-1 px-2 text-sm bg-slate-50 font-medium focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer print:hidden"
                >
                  <option value="step">מדרגה (Step)</option>
                  <option value="ramp">ליניארית / שיפוע (Ramp)</option>
                  <option value="parabolic">תאוצתית / פרבולה (Parabolic)</option>
                  <option value="impulse">הלם (Impulse)</option>
                </select>
                {academyMode && (
                  <button onClick={() => { setDrawerContent('INPUT_TYPES'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                    <Book className="w-4 h-4 text-purple-600" />
                  </button>
                )}
              </div>
              <span className="hidden print:block text-sm font-bold text-slate-600">
                כניסה: {inputType === 'step' ? 'מדרגה' : inputType === 'ramp' ? 'ליניארית' : inputType === 'impulse' ? 'הלם' : 'תאוצתית'}
              </span>
            </div>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeAnalysis.data} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                  <XAxis dataKey="t" type="number" tick={{fontSize: 12}} allowDuplicatedCategory={false} />
                  <YAxis tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <RechartsTooltip formatter={(value) => value.toFixed(3)} labelFormatter={(label) => `t = ${label}s`} />
                  <Line type="monotone" dataKey="y" name="Output (y)" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="u" name="Input (u)" stroke="#94a3b8" strokeDasharray="5 5" strokeWidth={1} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {inputType === 'step' ? (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4 bg-slate-50 print:bg-white print:border print:border-slate-200 p-4 rounded-lg">
                <div className="text-center">
                  <div className="text-xs text-slate-500 font-semibold mb-1">
                    <InfoTooltip text="האחוז שבו תגובת המערכת עוברת את הערך הסופי (מצב מתמיד) בשיא הראשון שלה." />
                    חריגת יתר (OS)
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{timeAnalysis.OS}</div>
                </div>
                <div className="text-center md:border-r border-slate-200 print:border-slate-300">
                  <div className="text-xs text-slate-500 font-semibold mb-1">
                    <InfoTooltip text="הזמן שלוקח לתגובת המערכת להגיע ולהישאר בתוך רצועה של 2% סביב הערך הסופי." />
                    זמן התייצבות (Ts)
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{timeAnalysis.Ts}</div>
                </div>
                <div className="text-center md:border-r border-slate-200 print:border-slate-300">
                  <div className="text-xs text-slate-500 font-semibold mb-1 flex justify-center items-center gap-1">
                    <InfoTooltip text={responseType === 'tracking' ? "ההפרש בין אות הכניסה לאות היציאה כאשר המערכת מגיעה למצב מתמיד (t -> ∞)." : "השפעת ההפרעה על היציאה במצב מתמיד (yss). בבקר אידיאלי תשאף ל-0."} />
                    {responseType === 'tracking' ? 'שגיאת עקיבה (ess)' : 'שגיאת הפרעה (yss)'}
                    {academyMode && (
                      <button onClick={() => { setDrawerContent('STEADY_STATE'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform print:hidden" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{timeAnalysis.ess}</div>
                </div>
                <div className="text-center md:border-r border-slate-200 print:border-slate-300">
                  <div className="text-xs text-slate-500 font-semibold mb-1 flex items-center justify-center gap-1">
                    <InfoTooltip text="מידת ההתנגדות של המערכת לתנודות. ζ < 1 מתאר מערכת תונדת (תת-ריסון)." />
                    יחס ריסון (ζ)
                    {academyMode && (
                      <button onClick={() => { setDrawerContent('SYSTEM_CHARS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform print:hidden" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{dominantDynamics.zeta}</div>
                </div>
                <div className="text-center md:border-r border-slate-200 print:border-slate-300">
                  <div className="text-xs text-slate-500 font-semibold mb-1">
                    <InfoTooltip text="תדירות התנודות העצמיות של המערכת ללא ריסון." />
                    תדר טבעי (ωn)
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{dominantDynamics.wn}</div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 mt-4 bg-slate-50 print:bg-white print:border print:border-slate-200 p-4 rounded-lg">
                <div className="text-center">
                  <div className="text-xs text-slate-500 font-semibold mb-1 flex justify-center items-center gap-1">
                    שגיאת עקיבה סופית e(t) בזמן t=20s
                    {academyMode && (
                      <button onClick={() => { setDrawerContent('STEADY_STATE'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform print:hidden" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{timeAnalysis.trackingError}</div>
                </div>
              </div>
            )}
          </div>

          {/* Frequency Domain - Bode */}
          <div className="lg:col-span-2 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <BarChart2 className="w-5 h-5"/> עקומות בודה (חוג פתוח)
              {academyMode && (
                <button onClick={() => { setDrawerContent('BODE_PLOT'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                  <Book className="w-4 h-4 text-purple-600" />
                </button>
              )}
            </h2>
            <div className="h-64 w-full flex flex-col gap-2" dir="ltr">
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bodeData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                    <XAxis dataKey="wLog" type="number" hide allowDuplicatedCategory={false} />
                    <YAxis tick={{fontSize: 10}} label={{ value: 'Mag (dB)', angle: -90, position: 'insideLeft', style:{fontSize:10} }} allowDuplicatedCategory={false} />
                    <RechartsTooltip labelFormatter={(v) => `w = 10^${v.toFixed(2)}`} formatter={(v) => [v.toFixed(1) + ' dB', 'Magnitude']} />
                    <Line type="monotone" dataKey="mag" stroke="#ea580c" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bodeData} margin={{ top: 0, right: 5, bottom: 5, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                    <XAxis dataKey="wLog" type="number" tick={{fontSize: 10}} tickFormatter={(v) => `10^${v}`} allowDuplicatedCategory={false} />
                    <YAxis tick={{fontSize: 10}} label={{ value: 'Phase (°)', angle: -90, position: 'insideLeft', style:{fontSize:10} }} allowDuplicatedCategory={false} />
                    <RechartsTooltip labelFormatter={(v) => `w = 10^${v.toFixed(2)}`} formatter={(v) => [v.toFixed(1) + '°', 'Phase']} />
                    <Line type="monotone" dataKey="phase" stroke="#0ea5e9" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="mt-4 flex flex-col md:flex-row gap-4 justify-center items-center bg-slate-50 p-4 rounded-lg print:bg-white print:border print:border-slate-200">
               <div className="text-center md:border-r border-slate-200 print:border-slate-300 md:pr-4">
                  <div className="text-xs text-slate-500 font-semibold mb-1 flex items-center justify-center gap-1">
                    עודף פאזה (PM)
                    {academyMode && (
                      <button onClick={() => { setDrawerContent('FREQUENCY_MARGINS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform print:hidden" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{stabilityMargins.pm}° בתדר {stabilityMargins.w_cg} rad/s</div>
               </div>
               <div className="text-center md:pl-4">
                  <div className="text-xs text-slate-500 font-semibold mb-1 flex items-center justify-center gap-1">
                    עודף הגבר (GM)
                    {academyMode && (
                      <button onClick={() => { setDrawerContent('FREQUENCY_MARGINS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform print:hidden" title="הצג חומר לימודי">
                        <Book className="w-3.5 h-3.5 text-purple-600" />
                      </button>
                    )}
                  </div>
                  <div className="text-lg font-bold text-slate-800" dir="ltr">{stabilityMargins.gm} dB בתדר {stabilityMargins.w_cp} rad/s</div>
               </div>
            </div>
          </div>

          {/* Routh Hurwitz Table */}
          <div className="lg:col-span-4 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5"/> ניתוח יציבות אלגברי - טבלת ראוט
              {academyMode && (
                <button onClick={() => { setDrawerContent('STABILITY'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                  <Book className="w-4 h-4 text-purple-600" />
                </button>
              )}
            </h2>
            <div className="overflow-x-auto" dir="ltr">
              <table className="min-w-max border-collapse border border-slate-300 mx-auto text-center font-serif text-sm">
                <tbody>
                  {routhArray.matrix.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      <td className="border border-slate-300 p-2 font-bold bg-slate-50 text-slate-700">s^{routhArray.degree - rowIndex}</td>
                      {row.map((val, colIndex) => {
                        let isTrailingZero = colIndex >= Math.ceil((routhArray.degree + 1) / 2);
                        if (isTrailingZero && Math.abs(val) < 1e-10) return <td key={colIndex} className="p-2 min-w-[60px]" />;
                        return (
                          <td key={colIndex} className={`border border-slate-300 p-2 min-w-[60px] ${colIndex === 0 ? 'bg-blue-50/50 font-semibold' : ''}`}>
                            {Math.abs(val) < 1e-10 ? '0' : val.toFixed(3).replace(/\.?0+$/, '')}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`mt-4 text-center font-bold text-lg p-3 rounded-lg ${routhArray.signChanges > 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>
              מספר חילופי סימן בעמודה הראשונה = {routhArray.signChanges}. כלומר, ישנם {routhArray.signChanges} שורשים במישור הימני (R.H.P).
            </div>
          </div>

          {/* Root Locus */}
          <div className="lg:col-span-2 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5"/> מקום גאומטרי של שורשים (מג"ש)
              {academyMode && (
                <button onClick={() => { setDrawerContent('ROOT_LOCUS'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                  <Book className="w-4 h-4 text-purple-600" />
                </button>
              )}
            </h2>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" dataKey="re" name="Real" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <YAxis type="number" dataKey="im" name="Imaginary" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <ZAxis range={[15, 15]} />
                  <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} formatter={(v, n) => [v.toFixed(2), n]} labelFormatter={() => ''} />
                  {/* Dense points to form lines without rendering bugs */}
                  <Scatter name="Root Locus" data={rootLocusData} fill="#8b5cf6" shape="circle" isAnimationActive={false} />
                  {/* Poles and Zeros */}
                  <Scatter name="Poles (X)" data={olRoots.map(r => ({ re: r.re, im: r.im }))} fill="#ef4444" shape="cross" isAnimationActive={false} />
                  <Scatter name="Zeros (O)" data={olZeros.map(r => ({ re: r.re, im: r.im }))} fill="#3b82f6" shape="circle" isAnimationActive={false} />
                  {/* Current CL Poles */}
                  <Scatter name="Closed-Loop Poles (⭐)" data={clRoots.map(r => ({ re: r.re, im: r.im }))} fill="#10b981" shape="star" isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="text-xs text-slate-500 text-center mt-2 flex flex-wrap justify-center gap-4">
              <span>השורשים מוצגים עבור חוג פתוח K משתנה מ-0 עד 50.</span>
              <span className="font-medium text-red-500">× קטבים</span> 
              <span className="font-medium text-blue-500">○ אפסים</span> 
              <span className="font-bold text-emerald-600">⭐ קטבי חוג סגור ב-K הנוכחי</span>
            </div>
          </div>

          {/* Nyquist */}
          <div className="lg:col-span-2 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5"/> עקום ניקוויסט
              {academyMode && (
                <button onClick={() => { setDrawerContent('NYQUIST'); setDrawerOpen(true); }} className="hover:scale-110 transition-transform bg-purple-100 p-1.5 rounded-full print:hidden" title="הצג חומר לימודי">
                  <Book className="w-4 h-4 text-purple-600" />
                </button>
              )}
            </h2>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1} />
                  <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />
                  <XAxis type="number" dataKey="re" name="Real" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <YAxis type="number" dataKey="im" name="Imaginary" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <ZAxis range={[10, 10]} />
                  <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} formatter={(v, n) => [v.toFixed(2), n]} labelFormatter={() => ''} />
                  <Scatter name="Nyquist Locus" data={nyquistData} fill="#10b981" line={{strokeWidth: 2}} shape={() => null} isAnimationActive={false} />
                  {/* -1 point */}
                  <Scatter name="Critical Point (-1,0)" data={[{ re: -1, im: 0 }]} fill="#ef4444" shape="cross" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
             <div className="mt-4 flex flex-col items-center bg-slate-50 p-4 rounded-lg border border-slate-200">
               <div className="flex justify-center gap-6 mb-2">
                  <span className="font-bold text-slate-700 font-serif" dir="ltr">N = {nyquistAnalysis.N}</span>
                  <span className="font-bold text-blue-700 font-serif" dir="ltr">P_OL+ = {nyquistAnalysis.P_OL_plus}</span>
                  <span className="font-bold text-red-700 font-serif" dir="ltr">P_CL+ = {nyquistAnalysis.P_CL_plus}</span>
               </div>
               {nyquistAnalysis.P_CL_plus === 0 ? (
                 <p className="text-emerald-600 font-bold text-sm">המערכת יציבה לחלוטין מכיוון ש- P_CL+ = 0</p>
               ) : (
                 <p className="text-red-600 font-bold text-sm">המערכת לא יציבה, ישנם {nyquistAnalysis.P_CL_plus} קטבים בחצי המישור הימני</p>
               )}
             </div>
          </div>

          {/* Pole-Zero Map (Closed Loop) */}
          <div className="lg:col-span-2 bg-white p-6 print:p-4 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:break-inside-avoid">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2"><Activity className="w-5 h-5"/> מפת קטבים ואפסים (pzmap) - חוג סגור</h2>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1} />
                  <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />
                  <XAxis type="number" dataKey="re" name="Real" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <YAxis type="number" dataKey="im" name="Imaginary" tick={{fontSize: 12}} domain={['auto', 'auto']} allowDuplicatedCategory={false} />
                  <ZAxis range={[50, 50]} />
                  <RechartsTooltip cursor={{ strokeDasharray: '3 3' }} formatter={(v, n) => [v.toFixed(2), n]} labelFormatter={() => ''} />
                  <Scatter name="Closed-Loop Poles" data={clRoots.map(r => ({ re: r.re, im: r.im }))} fill="#ef4444" shape="cross" isAnimationActive={false} />
                  <Scatter name="Closed-Loop Zeros" data={clZeros.map(r => ({ re: r.re, im: r.im }))} fill="#3b82f6" shape="circle" isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="text-xs text-slate-500 text-center mt-2 flex flex-wrap justify-center gap-4">
              <span className="font-medium text-red-500">× קטבי חוג סגור</span> 
              <span className="font-medium text-blue-500">○ אפסי חוג סגור</span> 
            </div>
          </div>

        </div>
      </div>

      {/* Academy Drawer */}
      <div className={`fixed inset-0 z-[60] transition-opacity duration-300 ${drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
        <div className={`absolute top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${drawerOpen ? 'translate-x-0' : 'translate-x-full'} overflow-y-auto`} dir="rtl">
          <div className="sticky top-0 bg-white/95 backdrop-blur z-10 p-4 border-b border-slate-200 flex justify-between items-center shadow-sm">
            <h2 className="text-2xl font-bold flex items-center gap-2 text-purple-800">
              <GraduationCap className="w-6 h-6" />
              מצב אקדמיה
            </h2>
            <button onClick={() => setDrawerOpen(false)} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6">
            {renderDrawerContent()}
          </div>
        </div>
      </div>

      {/* Modal Form for Polynomial Editing */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold mb-4">
              עריכת פונקציית תמסורת - {activeBlock === 'C' ? 'בקר C(s)' : activeBlock === 'P' ? 'מערכת P(s)' : 'משוב H(s)'}
            </h3>
            
            <div className="flex bg-slate-100 p-1 rounded-lg mb-6">
              <button 
                onClick={() => setModalMode('poly')} 
                className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${modalMode === 'poly' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                מקדמי פולינום (tf)
              </button>
              <button 
                onClick={() => setModalMode('zpk')} 
                className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${modalMode === 'zpk' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                קטבים ואפסים (zpk)
              </button>
            </div>

            {/* Live Formula Preview */}
            <div className="mb-6 flex flex-col items-center justify-center p-4 bg-blue-50 border border-blue-200 rounded-lg min-h-[80px]">
              <span className="text-xs text-blue-600 font-bold mb-2">תצוגה מקדימה:</span>
              <div className="scale-110">
                <TfDisplay tf={previewTf} />
              </div>
            </div>

            <div className="space-y-6">
              {modalMode === 'poly' ? (
                <>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">מונה (Numerator)</label>
                    <div className="flex gap-1 bg-slate-50 p-2 rounded-lg" dir="ltr">
                      {editTf.num.map((val, idx) => (
                        <div key={`num-${idx}`} className="flex-1 flex flex-col items-center">
                          <span className="text-xs text-slate-500 mb-1">s<sup>{5 - idx}</sup></span>
                          <input 
                            type="number" 
                            value={val}
                            onChange={(e) => {
                              const newNum = [...editTf.num];
                              newNum[idx] = e.target.value;
                              setEditTf({ ...editTf, num: newNum });
                            }}
                            className="w-full p-1 text-center border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">מכנה (Denominator)</label>
                    <div className="flex gap-1 bg-slate-50 p-2 rounded-lg" dir="ltr">
                      {editTf.den.map((val, idx) => (
                        <div key={`den-${idx}`} className="flex-1 flex flex-col items-center">
                          <span className="text-xs text-slate-500 mb-1">s<sup>{5 - idx}</sup></span>
                          <input 
                            type="number" 
                            value={val}
                            onChange={(e) => {
                              const newDen = [...editTf.den];
                              newDen[idx] = e.target.value;
                              setEditTf({ ...editTf, den: newDen });
                            }}
                            className="w-full p-1 text-center border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-slate-500 mb-4 bg-blue-50 p-3 rounded-lg border border-blue-100">
                    הזן את השורשים מופרדים בפסיקים. למשל: עבור הפולינום s^2(s+5) עליך להזין את הקטבים: 0, 0, -5
                  </p>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">הגבר (Gain - K)</label>
                    <input 
                      type="number" 
                      value={editZpk.k}
                      onChange={(e) => setEditZpk({ ...editZpk, k: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">אפסים (Zeros)</label>
                    <input 
                      type="text" 
                      placeholder="לדוגמה: -1, 2.5"
                      value={editZpk.z}
                      onChange={(e) => setEditZpk({ ...editZpk, z: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">קטבים (Poles)</label>
                    <input 
                      type="text" 
                      placeholder="לדוגמה: 0, 0, -5"
                      value={editZpk.p}
                      onChange={(e) => setEditZpk({ ...editZpk, p: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      dir="ltr"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="mt-8 flex justify-end gap-3">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">
                ביטול
              </button>
              <button onClick={handleSaveModal} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors shadow-sm">
                שמור הגדרות
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
