import React, { useState, useId } from 'react';
import type { Solution } from '../../types/chemistry';
import { SOLUTIONS_DATA } from '../../data/solutions';
import {
  Calculator,
  Percent,
  Sparkles,
  Zap,
  Info,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  FlaskConical,
  Scale,
  BookOpen,
} from 'lucide-react';

interface IonizationCalculatorProps {
  currentSolution?: Solution;
  concentration?: number;
}

type CalcMode = 'moles' | 'equilibrium' | 'vanthoff';

interface WeakElectrolytePreset {
  name: string;
  formula: string;
  type: 'acid' | 'base';
  kName: 'Ka' | 'Kb';
  kValue: number;
  kExponent: number; // e.g., 1.8 x 10^-5
  description: string;
}

const WEAK_PRESETS: WeakElectrolytePreset[] = [
  {
    name: 'Asam Asetat (CH₃COOH)',
    formula: 'CH₃COOH',
    type: 'acid',
    kName: 'Ka',
    kValue: 1.8,
    kExponent: -5,
    description: 'Asam cuka, asam lemah organik monovalen',
  },
  {
    name: 'Asam Format (HCOOH)',
    formula: 'HCOOH',
    type: 'acid',
    kName: 'Ka',
    kValue: 1.8,
    kExponent: -4,
    description: 'Asam semut, asam lemah monovalen',
  },
  {
    name: 'Asam Fluorida (HF)',
    formula: 'HF',
    type: 'acid',
    kName: 'Ka',
    kValue: 6.8,
    kExponent: -4,
    description: 'Asam halida lemah',
  },
  {
    name: 'Amonia / Amonium Hidroksida (NH₄OH)',
    formula: 'NH₄OH',
    type: 'base',
    kName: 'Kb',
    kValue: 1.8,
    kExponent: -5,
    description: 'Basa lemah berbau menyengat',
  },
  {
    name: 'Asam Sianida (HCN)',
    formula: 'HCN',
    type: 'acid',
    kName: 'Ka',
    kValue: 6.2,
    kExponent: -10,
    description: 'Asam sangat lemah',
  },
];

export const IonizationCalculator: React.FC<IonizationCalculatorProps> = ({
  currentSolution,
  concentration = 1.0,
}) => {
  const calcId = useId();
  const [activeMode, setActiveMode] = useState<CalcMode>('moles');
  const [showFormulaDetails, setShowFormulaDetails] = useState<boolean>(true);

  // --- MODE 1: MOLES / CONCENTRATION RATIO ---
  const [initialMoles, setInitialMoles] = useState<number>(0.1);
  const [ionizedMoles, setIonizedMoles] = useState<number>(0.005);
  const [unitMode, setUnitMode] = useState<'mol' | 'molar'>('mol');

  // --- MODE 2: EQUILIBRIUM CONSTANT (Ka / Kb & Molaritas) ---
  const [selectedPresetIndex, setSelectedPresetIndex] = useState<number>(0);
  const [kCoefficient, setKCoefficient] = useState<number>(1.8);
  const [kExponent, setKExponent] = useState<number>(-5);
  const [equilibriumMolarity, setEquilibriumMolarity] = useState<number>(concentration || 1.0);
  const [useExactFormula, setUseExactFormula] = useState<boolean>(false);

  // --- MODE 3: VAN 'T HOFF FACTOR (i & n) ---
  const [vanHoffI, setVanHoffI] = useState<number>(1.9);
  const [ionCountN, setIonCountN] = useState<number>(2);

  // Sync with current lab solution
  const handleSyncFromLab = () => {
    if (!currentSolution) return;

    if (currentSolution.category === 'strong') {
      setActiveMode('moles');
      setInitialMoles(0.1);
      setIonizedMoles(0.1); // alpha = 1
    } else if (currentSolution.category === 'none') {
      setActiveMode('moles');
      setInitialMoles(0.1);
      setIonizedMoles(0); // alpha = 0
    } else {
      // Weak
      if (currentSolution.id === 'hf') {
        setActiveMode('equilibrium');
        setSelectedPresetIndex(2);
        setKCoefficient(6.8);
        setKExponent(-4);
        setEquilibriumMolarity(concentration || 1.0);
      } else if (currentSolution.id === 'nh4oh') {
        setActiveMode('equilibrium');
        setSelectedPresetIndex(3);
        setKCoefficient(1.8);
        setKExponent(-5);
        setEquilibriumMolarity(concentration || 1.0);
      } else {
        // ch3cooh or default weak
        setActiveMode('equilibrium');
        setSelectedPresetIndex(0);
        setKCoefficient(1.8);
        setKExponent(-5);
        setEquilibriumMolarity(concentration || 1.0);
      }
    }
  };

  // Reset current mode values to standard examples
  const handleResetMode = () => {
    if (activeMode === 'moles') {
      setInitialMoles(0.1);
      setIonizedMoles(0.005);
    } else if (activeMode === 'equilibrium') {
      setSelectedPresetIndex(0);
      setKCoefficient(1.8);
      setKExponent(-5);
      setEquilibriumMolarity(1.0);
      setUseExactFormula(false);
    } else {
      setVanHoffI(1.9);
      setIonCountN(2);
    }
  };

  // Preset selection handler in Mode 2
  const handleSelectPreset = (idx: number) => {
    setSelectedPresetIndex(idx);
    if (idx >= 0 && idx < WEAK_PRESETS.length) {
      const preset = WEAK_PRESETS[idx];
      setKCoefficient(preset.kValue);
      setKExponent(preset.kExponent);
    }
  };

  // Quick preset selector for all 11 lab solutions
  const handleSelectLabSolutionPreset = (solId: string) => {
    const sol = SOLUTIONS_DATA.find((s) => s.id === solId);
    if (!sol) return;

    if (sol.category === 'strong') {
      setActiveMode('moles');
      setInitialMoles(0.1);
      setIonizedMoles(0.1);
    } else if (sol.category === 'none') {
      setActiveMode('moles');
      setInitialMoles(0.1);
      setIonizedMoles(0);
    } else {
      // Weak
      setActiveMode('equilibrium');
      if (sol.id === 'hf') {
        setSelectedPresetIndex(2);
        setKCoefficient(6.8);
        setKExponent(-4);
      } else if (sol.id === 'nh4oh') {
        setSelectedPresetIndex(3);
        setKCoefficient(1.8);
        setKExponent(-5);
      } else {
        setSelectedPresetIndex(0);
        setKCoefficient(1.8);
        setKExponent(-5);
      }
      setEquilibriumMolarity(concentration || 1.0);
    }
  };

  // --- CALCULATIONS ---

  // Mode 1 Calculation
  const safeInitialMoles = Math.max(0.000001, Number(initialMoles) || 0.1);
  const clampedIonizedMoles = Math.min(safeInitialMoles, Math.max(0, Number(ionizedMoles) || 0));
  const alphaMoles = clampedIonizedMoles / safeInitialMoles;
  const remainingMoles = safeInitialMoles - clampedIonizedMoles;

  // Mode 2 Calculation
  const safeMolarity = Math.max(0.0001, Number(equilibriumMolarity) || 1.0);
  const kConstValue = (Number(kCoefficient) || 1.8) * Math.pow(10, Number(kExponent) || -5);
  // Ostwald dilution approximation: alpha = sqrt(K / M)
  const approxAlpha = Math.sqrt(Math.max(0, kConstValue / safeMolarity));
  // Exact quadratic formula: M*alpha^2 + K*alpha - K = 0 => alpha = (-K + sqrt(K^2 + 4*M*K)) / (2*M)
  const exactAlpha =
    (-kConstValue + Math.sqrt(Math.pow(kConstValue, 2) + 4 * safeMolarity * kConstValue)) /
    (2 * safeMolarity);
  const chosenAlphaEq = useExactFormula ? exactAlpha : approxAlpha;
  const alphaEquilibrium = Math.min(1.0, Math.max(0, chosenAlphaEq));

  const currentPreset = WEAK_PRESETS[selectedPresetIndex] || WEAK_PRESETS[0];
  const ionConcentration = safeMolarity * alphaEquilibrium;
  const pHValue =
    currentPreset.type === 'acid'
      ? -Math.log10(Math.max(1e-14, ionConcentration))
      : 14 - -Math.log10(Math.max(1e-14, ionConcentration));

  // Mode 3 Calculation
  const safeIonCountN = Math.max(2, Math.round(Number(ionCountN) || 2));
  const safeVanHoffI = Math.min(safeIonCountN, Math.max(1.0, Number(vanHoffI) || 1.0));
  const alphaVanHoff = (safeVanHoffI - 1) / (safeIonCountN - 1);

  // Active Alpha & Category determination
  let currentAlpha = 0;
  if (activeMode === 'moles') {
    currentAlpha = alphaMoles;
  } else if (activeMode === 'equilibrium') {
    currentAlpha = alphaEquilibrium;
  } else {
    currentAlpha = alphaVanHoff;
  }

  // Precision clamp
  currentAlpha = Math.min(1.0, Math.max(0.0, currentAlpha));
  const alphaPercentage = (currentAlpha * 100).toFixed(2);

  // Category determination
  let categoryLabel = 'Elektrolit Lemah';
  let categoryBadgeClass = 'weak';
  let bulbStatusText = 'Menyala Redup';
  let bubbleStatusText = 'Sedikit Gelembung Gas';
  let categoryDescription =
    'Zat terurai sebagian menjadi ion-ion bebas (0 < α < 1). Sebagian besar zat masih berada dalam bentuk molekul netral.';

  if (currentAlpha >= 0.999) {
    categoryLabel = 'Elektrolit Kuat';
    categoryBadgeClass = 'strong';
    bulbStatusText = 'Menyala Terang';
    bubbleStatusText = 'Banyak Gelembung Gas di Elektroda';
    categoryDescription =
      'Zat terionisasi / terdisosiasi sempurna 100% (α = 1). Seluruh molekul terurai menjadi kation dan anion bebas pembawa muatan listrik.';
  } else if (currentAlpha <= 0.001) {
    categoryLabel = 'Non-Elektrolit';
    categoryBadgeClass = 'none';
    bulbStatusText = 'Lampu Padam (Tidak Menyala)';
    bubbleStatusText = 'Tidak Ada Gelembung Gas';
    categoryDescription =
      'Zat tidak mengalami ionisasi sama sekali (α = 0). Zat tetap berupa molekul netral yang tidak bermuatan, sehingga tidak dapat menghantarkan arus listrik.';
  }

  return (
    <div className="ionization-calc-card" id="kalkulator-derajat-ionisasi">
      {/* Header */}
      <div className="calc-header-row">
        <div className="calc-title-group">
          <div className="calc-icon-wrapper">
            <Calculator size={22} />
          </div>
          <div>
            <h3 className="calc-main-title">Kalkulator Derajat Ionisasi (&alpha;)</h3>
            <p className="calc-main-subtitle">
              Hitung tingkat penguraian zat menjadi ion-ion bebas berdasarkan mol zat, tetapan
              kesetimbangan (Ka/Kb), atau faktor Van &apos;t Hoff.
            </p>
          </div>
        </div>

        {/* Quick Sync with Active Lab Solution */}
        {currentSolution && (
          <button
            type="button"
            className="btn btn-outline btn-sm calc-sync-btn"
            onClick={handleSyncFromLab}
            title={`Sinkronkan data dengan larutan yang sedang diuji: ${currentSolution.name}`}
          >
            <FlaskConical size={14} className="text-cyan" />
            <span>Gunakan Parameter {currentSolution.chemicalFormula}</span>
          </button>
        )}
      </div>

      {/* Preset Solutions Quick Buttons */}
      <div className="calc-presets-bar">
        <span className="calc-presets-label">
          <Sparkles size={14} />
          <span>Preset Larutan Lab:</span>
        </span>
        <div className="calc-presets-list">
          {SOLUTIONS_DATA.slice(0, 7).map((sol) => (
            <button
              key={sol.id}
              type="button"
              className={`calc-preset-pill ${currentSolution?.id === sol.id ? 'current-lab' : ''}`}
              onClick={() => handleSelectLabSolutionPreset(sol.id)}
              title={`${sol.name} (${sol.categoryLabel}) - Klik untuk hitung α`}
            >
              <span>{sol.chemicalFormula}</span>
              <span className={`preset-mini-dot ${sol.category}`} />
            </button>
          ))}
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="calc-mode-switcher">
        <button
          type="button"
          className={`calc-mode-tab ${activeMode === 'moles' ? 'active' : ''}`}
          onClick={() => setActiveMode('moles')}
        >
          <Scale size={15} />
          <span>Metode 1: Rasio Mol / Konsentrasi (&alpha; = n<sub>ion</sub> / n<sub>0</sub>)</span>
        </button>

        <button
          type="button"
          className={`calc-mode-tab ${activeMode === 'equilibrium' ? 'active' : ''}`}
          onClick={() => setActiveMode('equilibrium')}
        >
          <FlaskConical size={15} />
          <span>Metode 2: Tetapan Ka / Kb (&alpha; = &radic;(K/M))</span>
        </button>

        <button
          type="button"
          className={`calc-mode-tab ${activeMode === 'vanthoff' ? 'active' : ''}`}
          onClick={() => setActiveMode('vanthoff')}
        >
          <Zap size={15} />
          <span>Metode 3: Faktor Van &apos;t Hoff (i = 1 + (n-1)&alpha;)</span>
        </button>
      </div>

      {/* Main Content Layout: Inputs (Left) and Results / Gauge (Right) */}
      <div className="calc-body-grid">
        {/* LEFT COLUMN: PARAMETER INPUTS */}
        <div className="calc-inputs-pane">
          {/* ================= MODE 1: MOLES ================= */}
          {activeMode === 'moles' && (
            <div className="calc-mode-fields">
              <div className="calc-field-group-header">
                <span className="cfg-title">Definisi Dasar Derajat Ionisasi</span>
                <div className="unit-toggle-group">
                  <button
                    type="button"
                    className={`unit-toggle-btn ${unitMode === 'mol' ? 'active' : ''}`}
                    onClick={() => setUnitMode('mol')}
                  >
                    Satuan Mol (mol)
                  </button>
                  <button
                    type="button"
                    className={`unit-toggle-btn ${unitMode === 'molar' ? 'active' : ''}`}
                    onClick={() => setUnitMode('molar')}
                  >
                    Konsentrasi (M)
                  </button>
                </div>
              </div>

              <div className="calc-form-group">
                <label htmlFor={`${calcId}-initial-moles`} className="calc-label">
                  <span>Jumlah {unitMode === 'mol' ? 'Mol Zat Mula-Mula (n₀)' : 'Konsentrasi Mula-Mula (M₀)'}</span>
                  <span className="calc-hint">Total zat sebelum terlarut</span>
                </label>
                <div className="calc-input-addon">
                  <input
                    id={`${calcId}-initial-moles`}
                    type="number"
                    step="0.01"
                    min="0.001"
                    max="10"
                    value={initialMoles}
                    onChange={(e) => setInitialMoles(Math.max(0.001, Number(e.target.value)))}
                    className="form-control"
                  />
                  <span className="addon-text">{unitMode}</span>
                </div>
              </div>

              <div className="calc-form-group">
                <label htmlFor={`${calcId}-ionized-moles`} className="calc-label">
                  <span>Jumlah {unitMode === 'mol' ? 'Mol Zat Terionisasi (n_terion)' : 'Konsentrasi Terionisasi (M_terion)'}</span>
                  <span className="calc-hint">Bagian yang terurai menjadi ion (maks: {safeInitialMoles})</span>
                </label>
                <div className="calc-input-addon">
                  <input
                    id={`${calcId}-ionized-moles`}
                    type="number"
                    step="0.005"
                    min="0"
                    max={safeInitialMoles}
                    value={ionizedMoles}
                    onChange={(e) => setIonizedMoles(Math.max(0, Number(e.target.value)))}
                    className="form-control"
                  />
                  <span className="addon-text">{unitMode}</span>
                </div>
              </div>

              {/* Quick Sliders / Helper Buttons */}
              <div className="calc-quick-actions">
                <span className="cqa-label">Preset Cepat Nilai:</span>
                <div className="cqa-buttons">
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => setIonizedMoles(safeInitialMoles)}
                  >
                    Terionisasi Total (100% / Kuat)
                  </button>
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => setIonizedMoles(Number((safeInitialMoles * 0.05).toFixed(4)))}
                  >
                    Terionisasi 5% (Lemah)
                  </button>
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => setIonizedMoles(0)}
                  >
                    Tidak Terionisasi (0% / Non)
                  </button>
                </div>
              </div>

              {/* Balance Box */}
              <div className="calc-balance-box">
                <div className="balance-item">
                  <span className="bi-lbl">Zat Mula-Mula:</span>
                  <strong className="bi-val">{safeInitialMoles} {unitMode}</strong>
                </div>
                <div className="balance-item">
                  <span className="bi-lbl">Zat Terurai (Ion):</span>
                  <strong className="bi-val text-cyan">{clampedIonizedMoles} {unitMode}</strong>
                </div>
                <div className="balance-item">
                  <span className="bi-lbl">Molekul Sisa:</span>
                  <strong className="bi-val text-amber">{Number(remainingMoles.toFixed(4))} {unitMode}</strong>
                </div>
              </div>
            </div>
          )}

          {/* ================= MODE 2: EQUILIBRIUM ================= */}
          {activeMode === 'equilibrium' && (
            <div className="calc-mode-fields">
              <div className="calc-field-group-header">
                <span className="cfg-title">Hukum Pengenceran Ostwald (Asam & Basa Lemah)</span>
                <span className="cfg-badge">Elektrolit Monovalen</span>
              </div>

              {/* Preset Weak Electrolyte Dropdown */}
              <div className="calc-form-group">
                <label htmlFor={`${calcId}-weak-preset`} className="calc-label">Pilih Senyawa Asam / Basa Lemah:</label>
                <select
                  id={`${calcId}-weak-preset`}
                  className="form-control"
                  value={selectedPresetIndex}
                  onChange={(e) => handleSelectPreset(Number(e.target.value))}
                >
                  {WEAK_PRESETS.map((p, idx) => (
                    <option key={p.formula} value={idx}>
                      {p.name} — {p.kName} = {p.kValue} × 10^{p.kExponent}
                    </option>
                  ))}
                  <option value={99}>Kustom (Input Nilai Ka/Kb Bebas)</option>
                </select>
              </div>

              {/* Ka / Kb Input Row */}
              <div className="calc-form-row">
                <div className="calc-form-group flex-1">
                  <label htmlFor={`${calcId}-k-coef`} className="calc-label">
                    <span>Koefisien {currentPreset.kName}:</span>
                  </label>
                  <input
                    id={`${calcId}-k-coef`}
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    value={kCoefficient}
                    onChange={(e) => setKCoefficient(Number(e.target.value))}
                    className="form-control"
                  />
                </div>
                <div className="calc-form-group flex-1">
                  <label htmlFor={`${calcId}-k-exp`} className="calc-label">
                    <span>Pangkat 10 (Eksponen):</span>
                  </label>
                  <div className="calc-input-addon">
                    <span className="addon-prefix">10 ^</span>
                    <input
                      id={`${calcId}-k-exp`}
                      type="number"
                      step="1"
                      min="-14"
                      max="-1"
                      value={kExponent}
                      onChange={(e) => setKExponent(Number(e.target.value))}
                      className="form-control"
                    />
                  </div>
                </div>
              </div>

              <div className="calc-form-group">
                <label htmlFor={`${calcId}-eq-molarity`} className="calc-label">
                  <span>Konsentrasi Molaritas Larutan (M):</span>
                  <span className="calc-hint">Sesuai pengenceran saat ini</span>
                </label>
                <div className="calc-input-addon">
                  <input
                    id={`${calcId}-eq-molarity`}
                    type="number"
                    step="0.1"
                    min="0.001"
                    max="5.0"
                    value={equilibriumMolarity}
                    onChange={(e) => setEquilibriumMolarity(Math.max(0.001, Number(e.target.value)))}
                    className="form-control"
                  />
                  <span className="addon-text">M (mol/L)</span>
                </div>
              </div>

              {/* Exact vs Approximation toggle */}
              <div className="calc-toggle-exact">
                <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={useExactFormula}
                    onChange={(e) => setUseExactFormula(e.target.checked)}
                  />
                  <span style={{ fontSize: '0.85rem', color: '#475569' }}>
                    Gunakan rumus kuadratik eksak (diperlukan jika &alpha; &gt; 5%)
                  </span>
                </label>
              </div>

              {/* pH Prediction Box */}
              <div className="calc-balance-box">
                <div className="balance-item">
                  <span className="bi-lbl">Nilai {currentPreset.kName}:</span>
                  <strong className="bi-val">{kCoefficient} &times; 10<sup>{kExponent}</sup></strong>
                </div>
                <div className="balance-item">
                  <span className="bi-lbl">[{currentPreset.type === 'acid' ? 'H⁺' : 'OH⁻'}]:</span>
                  <strong className="bi-val text-cyan">{ionConcentration.toExponential(3)} M</strong>
                </div>
                <div className="balance-item">
                  <span className="bi-lbl">Prediksi pH:</span>
                  <strong className="bi-val text-amber">{pHValue.toFixed(2)}</strong>
                </div>
              </div>
            </div>
          )}

          {/* ================= MODE 3: VAN 'T HOFF ================= */}
          {activeMode === 'vanthoff' && (
            <div className="calc-mode-fields">
              <div className="calc-field-group-header">
                <span className="cfg-title">Hubungan Sifat Koligatif & Faktor Van &apos;t Hoff</span>
                <span className="cfg-badge">i = 1 + (n - 1)&alpha;</span>
              </div>

              <div className="calc-form-group">
                <label htmlFor={`${calcId}-vanhoff-i`} className="calc-label">
                  <span>Faktor Van &apos;t Hoff Terukur (i):</span>
                  <span className="calc-hint">Rentang: 1.0 s/d {safeIonCountN}</span>
                </label>
                <div className="calc-input-addon">
                  <input
                    id={`${calcId}-vanhoff-i`}
                    type="number"
                    step="0.05"
                    min="1.0"
                    max={safeIonCountN}
                    value={vanHoffI}
                    onChange={(e) => setVanHoffI(Number(e.target.value))}
                    className="form-control"
                  />
                  <span className="addon-text">nilai i</span>
                </div>
              </div>

              <div className="calc-form-group">
                <label htmlFor={`${calcId}-ion-count-n`} className="calc-label">
                  <span>Jumlah Ion per Satuan Rumus (n):</span>
                  <span className="calc-hint">Contoh: NaCl &rarr; 2 ion, H₂SO₄ &rarr; 3 ion</span>
                </label>
                <select
                  id={`${calcId}-ion-count-n`}
                  className="form-control"
                  value={ionCountN}
                  onChange={(e) => {
                    const nVal = Number(e.target.value);
                    setIonCountN(nVal);
                    if (vanHoffI > nVal) setVanHoffI(nVal);
                  }}
                >
                  <option value={2}>n = 2 (Biner, misal: NaCl, HCl, CH₃COOH)</option>
                  <option value={3}>n = 3 (Ternair, misal: H₂SO₄, CaCl₂, Na₂SO₄)</option>
                  <option value={4}>n = 4 (Kuarternair, misal: AlCl₃, FeCl₃)</option>
                </select>
              </div>

              <div className="calc-quick-actions">
                <span className="cqa-label">Uji Sampel Ion:</span>
                <div className="cqa-buttons">
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => {
                      setIonCountN(2);
                      setVanHoffI(2.0);
                    }}
                  >
                    NaCl Ideal (i = 2, n = 2)
                  </button>
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => {
                      setIonCountN(2);
                      setVanHoffI(1.05);
                    }}
                  >
                    CH₃COOH (i = 1.05, n = 2)
                  </button>
                  <button
                    type="button"
                    className="cqa-btn"
                    onClick={() => {
                      setIonCountN(2);
                      setVanHoffI(1.0);
                    }}
                  >
                    Sukrosa (i = 1, n = 2)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Reset button */}
          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleResetMode}
              title="Kembalikan input ke contoh standar"
            >
              <RotateCcw size={13} />
              <span>Reset Input</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: RESULT CARDS & VISUAL GAUGE */}
        <div className="calc-results-pane">
          {/* Main Alpha Display Card */}
          <div className={`calc-result-display ${categoryBadgeClass}`}>
            <div className="crd-header">
              <span className="crd-lbl">Hasil Derajat Ionisasi (&alpha;)</span>
              <span className={`crd-cat-pill ${categoryBadgeClass}`}>
                {categoryLabel}
              </span>
            </div>

            <div className="crd-score-row">
              <div className="crd-main-score">
                <span className="alpha-symbol">&alpha; =</span>
                <span className="alpha-val">{currentAlpha.toFixed(4)}</span>
              </div>
              <div className="crd-percent-score">
                <Percent size={16} />
                <span>{alphaPercentage}% Terionisasi</span>
              </div>
            </div>

            {/* Visual Gauge Bar */}
            <div className="crd-gauge-wrap">
              <div className="gauge-track">
                <div
                  className={`gauge-fill ${categoryBadgeClass}`}
                  style={{ width: `${Math.min(100, Math.max(1, currentAlpha * 100))}%` }}
                />
              </div>
              <div className="gauge-scale-marks">
                <span className="mark-item">
                  <strong>0</strong> (Nonelektrolit)
                </span>
                <span className="mark-item">
                  <strong>0.5</strong> (50%)
                </span>
                <span className="mark-item">
                  <strong>1.0</strong> (Elektrolit Kuat)
                </span>
              </div>
            </div>

            {/* Practical Laboratory Behaviour Impact */}
            <div className="crd-lab-impact-grid">
              <div className="impact-box">
                <div className="impact-icon-wrap">
                  <Lightbulb size={18} className={currentAlpha > 0.05 ? 'bulb-glow-icon' : ''} />
                </div>
                <div>
                  <span className="impact-lbl">Perilaku Lampu:</span>
                  <strong className="impact-val">{bulbStatusText}</strong>
                </div>
              </div>

              <div className="impact-box">
                <div className="impact-icon-wrap">
                  <Sparkles size={18} />
                </div>
                <div>
                  <span className="impact-lbl">Gelembung Gas:</span>
                  <strong className="impact-val">{bubbleStatusText}</strong>
                </div>
              </div>
            </div>

            <p className="crd-explanation">{categoryDescription}</p>
          </div>

          {/* Toggle Step-by-Step Mathematical Explanation */}
          <div className="calc-steps-card">
            <button
              type="button"
              className="calc-steps-toggle-btn"
              onClick={() => setShowFormulaDetails(!showFormulaDetails)}
            >
              <div className="steps-btn-label">
                <BookOpen size={16} className="text-blue" />
                <span>Langkah Perhitungan Matematis</span>
              </div>
              {showFormulaDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showFormulaDetails && (
              <div className="calc-steps-content">
                {activeMode === 'moles' && (
                  <div className="step-math-flow">
                    <div className="step-math-row">
                      <span className="step-badge">1</span>
                      <div className="step-text">
                        <strong>Rumus Pokok:</strong>
                        <div className="math-formula-box">
                          &alpha; = Jumlah mol terionisasi / Jumlah mol mula-mula
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">2</span>
                      <div className="step-text">
                        <strong>Substitusi Nilai:</strong>
                        <div className="math-formula-box">
                          &alpha; = {clampedIonizedMoles} {unitMode} / {safeInitialMoles} {unitMode}
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">3</span>
                      <div className="step-text">
                        <strong>Hasil Akhir:</strong>
                        <div className="math-formula-box highlight">
                          &alpha; = <strong>{currentAlpha.toFixed(4)}</strong> &hArr; {alphaPercentage}%
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeMode === 'equilibrium' && (
                  <div className="step-math-flow">
                    <div className="step-math-row">
                      <span className="step-badge">1</span>
                      <div className="step-text">
                        <strong>Rumus Hukum Pengenceran Ostwald:</strong>
                        <div className="math-formula-box">
                          &alpha; = &radic;({currentPreset.kName} / M)
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">2</span>
                      <div className="step-text">
                        <strong>Substitusi Nilai:</strong>
                        <div className="math-formula-box">
                          &alpha; = &radic;({kConstValue.toExponential(2)} / {safeMolarity})
                          = &radic;{(kConstValue / safeMolarity).toExponential(3)}
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">3</span>
                      <div className="step-text">
                        <strong>Hasil Akhir Derajat Ionisasi:</strong>
                        <div className="math-formula-box highlight">
                          &alpha; = <strong>{currentAlpha.toFixed(4)}</strong> &hArr; {alphaPercentage}%
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeMode === 'vanthoff' && (
                  <div className="step-math-flow">
                    <div className="step-math-row">
                      <span className="step-badge">1</span>
                      <div className="step-text">
                        <strong>Hubungan Faktor Van &apos;t Hoff:</strong>
                        <div className="math-formula-box">
                          i = 1 + (n - 1)&alpha; &rArr; &alpha; = (i - 1) / (n - 1)
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">2</span>
                      <div className="step-text">
                        <strong>Substitusi Nilai:</strong>
                        <div className="math-formula-box">
                          &alpha; = ({safeVanHoffI} - 1) / ({safeIonCountN} - 1)
                          = {(safeVanHoffI - 1).toFixed(2)} / {safeIonCountN - 1}
                        </div>
                      </div>
                    </div>

                    <div className="step-math-row">
                      <span className="step-badge">3</span>
                      <div className="step-text">
                        <strong>Hasil Akhir:</strong>
                        <div className="math-formula-box highlight">
                          &alpha; = <strong>{currentAlpha.toFixed(4)}</strong> &hArr; {alphaPercentage}%
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Educational Concept Footer */}
      <div className="calc-edu-footer">
        <Info size={16} className="text-blue" />
        <span className="cef-text">
          <strong>Intisari Konsep:</strong> Nilai derajat ionisasi berada pada rentang{' '}
          <code>0 &le; &alpha; &le; 1</code>. Semakin besar nilai &alpha;, semakin banyak ion yang
          dihasilkan larutan dan semakin kuat kemampuan larutan menghantarkan arus listrik.
        </span>
      </div>
    </div>
  );
};
