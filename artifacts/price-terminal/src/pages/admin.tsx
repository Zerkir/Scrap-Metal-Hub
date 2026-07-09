import { useState, useRef, useEffect } from 'react';
import { Link } from 'wouter';
import { 
  useGetNonFerrousConfigs, 
  useUpdateNonFerrousConfig,
  useGetFerrousConfigs,
  useUpdateFerrousConfig,
  useUpdateMandiRate,
  useGetLmeRates,
  useGetForexRate
} from '@workspace/api-client-react';
import type { NonFerrousConfig, FerrousConfig } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Save, Edit3, Check, X, RefreshCw, AlertCircle, Database } from 'lucide-react';
import { format, parseISO } from 'date-fns';

export default function AdminPage() {
  const { toast } = useToast();
  // Using fixed query config for admin panel
  const [city] = useState("Hyderabad");

  const { data: nfConfigs, isLoading: loadingNf, refetch: refetchNf } = useGetNonFerrousConfigs();
  const { data: fConfigs, isLoading: loadingF, refetch: refetchF } = useGetFerrousConfigs();
  const { data: lmeRates } = useGetLmeRates();
  const { data: forex } = useGetForexRate();

  const nfCityConfigs = nfConfigs?.filter(c => c.city === city) || [];
  const fCityConfigs = fConfigs?.filter(c => c.city === city) || [];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground font-mono text-sm pb-20">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-border bg-card sticky top-0 z-20 shadow-sm">
        <div className="flex items-center gap-4">
          <Link href="/" className="p-2 border border-border bg-background hover:bg-muted hover:text-primary transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex flex-col">
            <h1 className="text-primary font-bold tracking-wider text-base uppercase">Price Terminal Admin</h1>
            <span className="text-xs text-muted-foreground">Configuring rules for: <strong className="text-foreground">{city}</strong></span>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-12">
        
        {/* NON-FERROUS SECTION */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 bg-primary" />
            <h2 className="text-xl font-bold tracking-widest uppercase text-foreground">Non-Ferrous Config</h2>
            <div className="flex-1 h-px bg-border/50 ml-4" />
          </div>
          
          <div className="text-xs text-muted-foreground mb-4">
            Formula: Rate = (LME Price USD × Forex Rate) × Grade Discount Factor + Local Adjustment
          </div>

          <div className="border border-border bg-card/50 overflow-hidden">
            {loadingNf ? (
              <div className="p-8 text-center text-muted-foreground uppercase text-xs flex justify-center items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading configurations...
              </div>
            ) : nfCityConfigs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground uppercase text-xs">No non-ferrous configs found</div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="p-3 font-normal">Material</th>
                      <th className="p-3 font-normal">Grade</th>
                      <th className="p-3 font-normal w-40 text-right">Discount Factor (%)</th>
                      <th className="p-3 font-normal w-48 text-right">Local Adj (±₹)</th>
                      <th className="p-3 font-normal w-32 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {nfCityConfigs.map(config => (
                      <NfConfigRow key={config.id} config={config} onSuccess={refetchNf} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* FERROUS SECTION */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 bg-primary" />
            <h2 className="text-xl font-bold tracking-widest uppercase text-foreground">Ferrous Config</h2>
            <div className="flex-1 h-px bg-border/50 ml-4" />
          </div>

          <div className="text-xs text-muted-foreground mb-4">
            Formula: Rate = Mandi Reference Rate + Grade Spread + IF Demand Premium + Logistics Cost
          </div>

          <div className="border border-border bg-card/50 overflow-hidden">
            {loadingF ? (
              <div className="p-8 text-center text-muted-foreground uppercase text-xs flex justify-center items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading configurations...
              </div>
            ) : fCityConfigs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground uppercase text-xs">No ferrous configs found</div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="p-3 font-normal">Material / Grade</th>
                      <th className="p-3 font-normal w-48">Mandi Rate (₹/kg)</th>
                      <th className="p-3 font-normal w-32 text-right">Spread</th>
                      <th className="p-3 font-normal w-32 text-right">IF Premium</th>
                      <th className="p-3 font-normal w-32 text-right">Logistics</th>
                      <th className="p-3 font-normal w-32 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {fCityConfigs.map(config => (
                      <FConfigRow key={config.id} config={config} onSuccess={refetchF} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

      </main>

      {/* FIXED DATA FEED STATUS PANEL */}
      <div className="fixed bottom-0 left-0 right-0 border-t border-border bg-card p-4 z-30 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs uppercase font-bold text-foreground">
            <Database className="w-4 h-4 text-primary" />
            External Data Feeds
          </div>
          
          <div className="flex gap-8">
            <div className="flex flex-col border-l border-border pl-4">
              <span className="text-xs text-muted-foreground uppercase mb-1">Forex (USD/INR)</span>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">{forex ? `₹${forex.usdInr.toFixed(4)}` : '---'}</span>
                <span className="px-1.5 py-0.5 bg-muted text-[10px] text-muted-foreground border border-border/50 uppercase">
                  {forex?.source || 'loading'}
                </span>
              </div>
            </div>
            
            <div className="flex flex-col border-l border-border pl-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs text-muted-foreground uppercase">LME Snapshot</span>
                {lmeRates?.isMock && (
                  <span className="px-1.5 py-0.5 bg-chart-1/10 text-chart-1 border border-chart-1/30 text-[10px] uppercase tracking-wider flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Mock Data
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4">
                {lmeRates && Object.entries(lmeRates.rates).slice(0, 3).map(([key, val]) => (
                  <div key={key} className="flex gap-1 text-sm">
                    <span className="text-muted-foreground">{key}</span>
                    <span className="font-bold">${val}</span>
                  </div>
                ))}
                {lmeRates?.updatedAt && (
                  <span className="text-[10px] text-muted-foreground ml-2 uppercase">
                    Updated {format(parseISO(lmeRates.updatedAt), 'HH:mm')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Subcomponents for inline editing

function NfConfigRow({ config, onSuccess }: { config: NonFerrousConfig; onSuccess: () => void }) {
  const [isEditing, setIsEditing] = useState(false);
  const [discountFactorStr, setDiscountFactorStr] = useState((config.gradeDiscountFactor * 100).toFixed(2));
  const [localAdjStr, setLocalAdjStr] = useState(config.localAdjustmentInr.toFixed(2));
  
  const { toast } = useToast();
  const updateMutation = useUpdateNonFerrousConfig();

  const handleSave = () => {
    const factor = parseFloat(discountFactorStr) / 100;
    const adj = parseFloat(localAdjStr);
    
    if (isNaN(factor) || isNaN(adj)) {
      toast({ title: "Invalid input", description: "Please enter valid numbers", variant: "destructive" });
      return;
    }

    updateMutation.mutate({ 
      id: config.id, 
      data: { gradeDiscountFactor: factor, localAdjustmentInr: adj } 
    }, {
      onSuccess: () => {
        toast({ title: "Config updated", description: `${config.materialName} ${config.grade} updated successfully.` });
        setIsEditing(false);
        onSuccess();
      },
      onError: () => {
        toast({ title: "Update failed", description: "Could not save configuration.", variant: "destructive" });
      }
    });
  };

  const handleCancel = () => {
    setDiscountFactorStr((config.gradeDiscountFactor * 100).toFixed(2));
    setLocalAdjStr(config.localAdjustmentInr.toFixed(2));
    setIsEditing(false);
  };

  return (
    <tr className="hover:bg-muted/20 transition-colors group">
      <td className="p-3 font-bold border-l-2 border-transparent group-hover:border-primary">{config.materialName}</td>
      <td className="p-3 text-muted-foreground">{config.grade}</td>
      
      <td className="p-3 text-right">
        {isEditing ? (
          <div className="flex items-center justify-end gap-1">
            <input 
              className="w-20 bg-background border border-primary px-2 py-1 text-right text-sm focus:outline-none focus:ring-1 focus:ring-primary text-primary font-bold"
              value={discountFactorStr}
              onChange={(e) => setDiscountFactorStr(e.target.value)}
            />
            <span className="text-muted-foreground">%</span>
          </div>
        ) : (
          <span className="font-bold text-foreground">{(config.gradeDiscountFactor * 100).toFixed(2)}%</span>
        )}
      </td>
      
      <td className="p-3 text-right">
        {isEditing ? (
          <div className="flex items-center justify-end gap-1">
            <span className="text-muted-foreground">₹</span>
            <input 
              className="w-20 bg-background border border-primary px-2 py-1 text-right text-sm focus:outline-none focus:ring-1 focus:ring-primary text-primary font-bold"
              value={localAdjStr}
              onChange={(e) => setLocalAdjStr(e.target.value)}
            />
          </div>
        ) : (
          <span className="font-bold text-foreground">
            ₹{config.localAdjustmentInr > 0 ? '+' : ''}{config.localAdjustmentInr.toFixed(2)}
          </span>
        )}
      </td>
      
      <td className="p-3 text-center">
        {isEditing ? (
          <div className="flex justify-center gap-2">
            <button onClick={handleSave} disabled={updateMutation.isPending} className="p-1.5 bg-primary/20 text-primary border border-primary/50 hover:bg-primary hover:text-primary-foreground transition-colors">
              {updateMutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            </button>
            <button onClick={handleCancel} disabled={updateMutation.isPending} className="p-1.5 bg-background text-muted-foreground border border-border hover:border-muted-foreground transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button onClick={() => setIsEditing(true)} className="px-3 py-1 bg-background text-muted-foreground border border-border hover:border-primary hover:text-primary text-xs uppercase transition-colors flex items-center gap-1 mx-auto opacity-0 group-hover:opacity-100 focus:opacity-100">
            <Edit3 className="w-3 h-3" /> Edit
          </button>
        )}
      </td>
    </tr>
  );
}

function FConfigRow({ config, onSuccess }: { config: FerrousConfig; onSuccess: () => void }) {
  const [editingMandi, setEditingMandi] = useState(false);
  const [editingSpreads, setEditingSpreads] = useState(false);
  
  const [mandiRateStr, setMandiRateStr] = useState(config.mandiReferenceRateInr.toFixed(2));
  
  const [spreadStr, setSpreadStr] = useState(config.gradeSpreadInr.toFixed(2));
  const [ifPremiumStr, setIfPremiumStr] = useState(config.ifDemandPremiumInr.toFixed(2));
  const [logisticsStr, setLogisticsStr] = useState(config.logisticsCostInr.toFixed(2));
  
  const { toast } = useToast();
  const updateMandiMutation = useUpdateMandiRate();
  const updateConfigMutation = useUpdateFerrousConfig();

  const handleSaveMandi = () => {
    const rate = parseFloat(mandiRateStr);
    if (isNaN(rate)) { toast({ title: "Invalid input", variant: "destructive" }); return; }

    updateMandiMutation.mutate({ id: config.id, data: { mandiReferenceRateInr: rate } }, {
      onSuccess: () => {
        toast({ title: "Mandi rate updated" });
        setEditingMandi(false);
        onSuccess();
      }
    });
  };

  const handleSaveSpreads = () => {
    const spread = parseFloat(spreadStr);
    const premium = parseFloat(ifPremiumStr);
    const log = parseFloat(logisticsStr);
    
    if (isNaN(spread) || isNaN(premium) || isNaN(log)) {
      toast({ title: "Invalid input", variant: "destructive" }); return;
    }

    updateConfigMutation.mutate({ 
      id: config.id, 
      data: { gradeSpreadInr: spread, ifDemandPremiumInr: premium, logisticsCostInr: log } 
    }, {
      onSuccess: () => {
        toast({ title: "Spreads updated" });
        setEditingSpreads(false);
        onSuccess();
      }
    });
  };

  return (
    <tr className="hover:bg-muted/20 transition-colors group">
      <td className="p-3 border-l-2 border-transparent group-hover:border-primary">
        <div className="font-bold text-foreground">{config.materialName}</div>
        <div className="text-muted-foreground">{config.grade}</div>
      </td>
      
      <td className="p-3">
        {editingMandi ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-background border border-primary px-2 py-1">
              <span className="text-muted-foreground mr-1">₹</span>
              <input 
                className="w-16 bg-transparent text-sm focus:outline-none text-primary font-bold"
                value={mandiRateStr}
                onChange={(e) => setMandiRateStr(e.target.value)}
              />
            </div>
            <button onClick={handleSaveMandi} disabled={updateMandiMutation.isPending} className="p-1 text-primary hover:bg-primary/20">
              <Check className="w-4 h-4" />
            </button>
            <button onClick={() => { setEditingMandi(false); setMandiRateStr(config.mandiReferenceRateInr.toFixed(2)); }} className="p-1 text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between group/mandi">
            <div className="flex flex-col">
              <span className="font-bold text-base text-chart-1">₹{config.mandiReferenceRateInr.toFixed(2)}</span>
              {config.mandiUpdatedAt && (
                <span className="text-[10px] text-muted-foreground/60 uppercase">
                  {format(parseISO(config.mandiUpdatedAt), 'MMM dd, HH:mm')}
                </span>
              )}
            </div>
            <button onClick={() => setEditingMandi(true)} className="p-1 text-muted-foreground hover:text-primary opacity-0 group-hover/mandi:opacity-100 transition-opacity">
              <Edit3 className="w-3 h-3" />
            </button>
          </div>
        )}
      </td>
      
      <td className="p-3 text-right">
        {editingSpreads ? (
          <input className="w-16 bg-background border border-primary px-1 py-1 text-right text-sm focus:outline-none text-primary" value={spreadStr} onChange={(e) => setSpreadStr(e.target.value)} />
        ) : (
          <span className="text-foreground">₹{config.gradeSpreadInr.toFixed(2)}</span>
        )}
      </td>
      
      <td className="p-3 text-right">
        {editingSpreads ? (
          <input className="w-16 bg-background border border-primary px-1 py-1 text-right text-sm focus:outline-none text-primary" value={ifPremiumStr} onChange={(e) => setIfPremiumStr(e.target.value)} />
        ) : (
          <span className="text-foreground">₹{config.ifDemandPremiumInr.toFixed(2)}</span>
        )}
      </td>
      
      <td className="p-3 text-right">
        {editingSpreads ? (
          <input className="w-16 bg-background border border-primary px-1 py-1 text-right text-sm focus:outline-none text-primary" value={logisticsStr} onChange={(e) => setLogisticsStr(e.target.value)} />
        ) : (
          <span className="text-foreground">₹{config.logisticsCostInr.toFixed(2)}</span>
        )}
      </td>
      
      <td className="p-3 text-center">
        {editingSpreads ? (
          <div className="flex justify-center gap-2">
            <button onClick={handleSaveSpreads} disabled={updateConfigMutation.isPending} className="p-1.5 bg-primary/20 text-primary border border-primary/50 hover:bg-primary hover:text-primary-foreground transition-colors">
              {updateConfigMutation.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            </button>
            <button onClick={() => { setEditingSpreads(false); setSpreadStr(config.gradeSpreadInr.toFixed(2)); setIfPremiumStr(config.ifDemandPremiumInr.toFixed(2)); setLogisticsStr(config.logisticsCostInr.toFixed(2)); }} disabled={updateConfigMutation.isPending} className="p-1.5 bg-background text-muted-foreground border border-border hover:border-muted-foreground transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button onClick={() => setEditingSpreads(true)} className="px-3 py-1 bg-background text-muted-foreground border border-border hover:border-primary hover:text-primary text-xs uppercase transition-colors flex items-center gap-1 mx-auto opacity-0 group-hover:opacity-100 focus:opacity-100">
            <Edit3 className="w-3 h-3" /> Edit Spreads
          </button>
        )}
      </td>
    </tr>
  );
}
