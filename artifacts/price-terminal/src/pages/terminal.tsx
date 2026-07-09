import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useGetCurrentPrices, useGetPriceHistory } from '@workspace/api-client-react';
import type { PriceRow, PriceRowPriceSource } from '@workspace/api-client-react';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer 
} from 'recharts';
import { format, parseISO } from 'date-fns';
import { 
  TrendingUp, TrendingDown, Minus, Settings, ChevronDown, ChevronUp, AlertCircle, RefreshCw
} from 'lucide-react';

export default function TerminalPage() {
  const [selectedCity, setSelectedCity] = useState("Hyderabad");
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: prices, isLoading, isError } = useGetCurrentPrices(selectedCity, {
    query: { refetchInterval: 30000 } as any
  });

  const nonFerrous = useMemo(() => prices?.filter(p => p.type === 'non_ferrous') || [], [prices]);
  const ferrous = useMemo(() => prices?.filter(p => p.type === 'ferrous') || [], [prices]);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground selection:bg-primary/30 font-mono text-sm">
      {/* Header Bar */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-border bg-card">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-chart-2 animate-pulse" />
            <h1 className="text-primary font-bold tracking-wider text-base uppercase">MetalX Price Terminal</h1>
          </div>
          
          <div className="relative">
            <button 
              className="flex items-center gap-2 px-3 py-1 bg-background border border-border hover:border-primary/50 hover:text-primary transition-colors text-xs uppercase"
              onClick={() => setCityDropdownOpen(!cityDropdownOpen)}
            >
              {selectedCity}
              <ChevronDown className="w-3 h-3" />
            </button>
            
            {cityDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 w-48 bg-card border border-border shadow-lg z-50">
                <button 
                  className="w-full text-left px-3 py-2 text-xs hover:bg-muted text-primary"
                  onClick={() => { setSelectedCity("Hyderabad"); setCityDropdownOpen(false); }}
                >
                  Hyderabad
                </button>
                <div className="w-full text-left px-3 py-2 text-xs text-muted-foreground bg-background cursor-not-allowed border-t border-border">
                  Mumbai (Coming Soon)
                </div>
                <div className="w-full text-left px-3 py-2 text-xs text-muted-foreground bg-background cursor-not-allowed border-t border-border">
                  Delhi NCR (Coming Soon)
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="px-2 py-0.5 border border-primary/30 text-primary bg-primary/5 text-xs uppercase tracking-widest hidden sm:block">
            View Only — Trading Coming Soon
          </div>
          <Link href="/admin" className="p-1.5 text-muted-foreground hover:text-primary transition-colors hover:bg-muted border border-transparent hover:border-border">
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* Ticker Tape */}
      <div className="h-8 border-b border-border bg-card flex items-center overflow-hidden whitespace-nowrap group">
        {!isLoading && prices && prices.length > 0 ? (
          <div className="inline-flex items-center w-max animate-ticker group-hover:[animation-play-state:paused]">
            {/* Double the content for smooth seamless scroll */}
            {[...prices, ...prices].map((p, i) => (
              <div key={`${p.materialId}-${p.grade}-${i}`} className="flex items-center gap-2 px-4 border-r border-border/50">
                <span className="text-muted-foreground">{p.name} {p.grade}</span>
                <span className="font-bold">₹{p.rateInrPerKg.toFixed(2)}</span>
                <span className={`flex items-center text-xs ${
                  p.changeInr > 0 ? 'text-chart-2' : p.changeInr < 0 ? 'text-chart-3' : 'text-muted-foreground'
                }`}>
                  {p.changeInr > 0 ? <TrendingUp className="w-3 h-3 mr-0.5" /> : 
                   p.changeInr < 0 ? <TrendingDown className="w-3 h-3 mr-0.5" /> : 
                   <Minus className="w-3 h-3 mr-0.5" />}
                  {Math.abs(p.changeInr).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full text-center text-muted-foreground text-xs uppercase opacity-50">
            {isLoading ? "Loading Data Feed..." : "Data Feed Unavailable"}
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-auto terminal-scroll p-4 pb-20">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-4">
            <RefreshCw className="w-6 h-6 animate-spin opacity-50" />
            <div className="uppercase tracking-widest text-xs">Initializing Terminal Feed...</div>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center h-64 text-chart-3 gap-4 border border-chart-3/20 bg-chart-3/5 p-6 max-w-md mx-auto">
            <AlertCircle className="w-8 h-8" />
            <div className="uppercase tracking-widest text-sm font-bold">Data Feed Connection Error</div>
            <div className="text-xs opacity-80 text-center">Unable to fetch live prices. The market data server may be down or unreachable.</div>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto space-y-8">
            
            <PriceTableSection 
              title="Non-Ferrous Metals" 
              data={nonFerrous} 
              expandedRow={expandedRow}
              setExpandedRow={setExpandedRow}
              city={selectedCity}
            />
            
            <PriceTableSection 
              title="Ferrous Metals" 
              data={ferrous} 
              expandedRow={expandedRow}
              setExpandedRow={setExpandedRow}
              city={selectedCity}
            />

          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 h-8 border-t border-border bg-background flex items-center justify-between px-4 text-xs text-muted-foreground z-10">
        <div className="flex items-center gap-3">
          <span className="w-1.5 h-1.5 rounded-full bg-chart-2 animate-pulse" />
          Rates updated every 30 seconds
          {prices && prices.length > 0 && (
            <>
              <span className="opacity-40">·</span>
              <SourceBadge source={prices[0].priceSource} />
              <span className="opacity-50">
                LME synced {format(parseISO(prices[0].lmeSyncedAt), 'HH:mm')}
              </span>
            </>
          )}
        </div>
        <div className="uppercase opacity-70">
          Prices indicative, not transactional
        </div>
      </footer>
    </div>
  );
}

function PriceTableSection({ 
  title, 
  data, 
  expandedRow, 
  setExpandedRow,
  city
}: { 
  title: string; 
  data: PriceRow[]; 
  expandedRow: number | null; 
  setExpandedRow: (id: number | null) => void;
  city: string;
}) {
  if (!data || data.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="w-1 h-5 bg-primary" />
        <h2 className="text-lg font-bold tracking-widest uppercase text-foreground/90">{title}</h2>
        <div className="flex-1 h-px bg-border/50 ml-4" />
      </div>

      <div className="border border-border bg-card/50">
        <div className="grid grid-cols-12 gap-4 px-4 py-2 border-b border-border text-xs text-muted-foreground uppercase tracking-wider bg-muted/20">
          <div className="col-span-2">Material</div>
          <div className="col-span-2">Grade</div>
          <div className="col-span-2 text-right">Rate (₹/kg)</div>
          <div className="col-span-1 text-right">Chg (₹)</div>
          <div className="col-span-1 text-right">Chg (%)</div>
          <div className="col-span-1 text-right text-muted-foreground/60">High</div>
          <div className="col-span-1 text-right text-muted-foreground/60">Low</div>
          <div className="col-span-2 text-right">Updated</div>
        </div>

        <div className="divide-y divide-border/50">
          {data.map((row, idx) => {
            const isUp = row.changeInr > 0;
            const isDown = row.changeInr < 0;
            const isExpanded = expandedRow === row.materialId;
            
            return (
              <div key={`${row.materialId}-${row.grade}`} className="flex flex-col group transition-colors">
                <div 
                  className={`grid grid-cols-12 gap-4 px-4 py-3 items-center cursor-pointer hover:bg-muted/40 transition-colors relative ${
                    isExpanded ? 'bg-muted/30' : ''
                  }`}
                  onClick={() => setExpandedRow(isExpanded ? null : row.materialId)}
                >
                  {/* Status left border indicator */}
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                    isUp ? 'bg-chart-2/80' : isDown ? 'bg-chart-3/80' : 'bg-transparent'
                  }`} />
                  
                  <div className="col-span-2 font-bold">{row.name}</div>
                  <div className="col-span-2 text-muted-foreground group-hover:text-foreground/80 transition-colors">{row.grade}</div>
                  
                  <div className={`col-span-2 text-right font-bold text-base ${
                    isUp ? 'text-chart-2' : isDown ? 'text-chart-3' : ''
                  }`}>
                    {row.rateInrPerKg.toFixed(2)}
                  </div>
                  
                  <div className="col-span-1 text-right flex items-center justify-end">
                    {isUp ? <TrendingUp className="w-3 h-3 mr-1 text-chart-2" /> : 
                     isDown ? <TrendingDown className="w-3 h-3 mr-1 text-chart-3" /> : null}
                    <span className={isUp ? 'text-chart-2' : isDown ? 'text-chart-3' : 'text-muted-foreground'}>
                      {isUp ? '+' : ''}{row.changeInr.toFixed(2)}
                    </span>
                  </div>
                  
                  <div className={`col-span-1 text-right ${isUp ? 'text-chart-2' : isDown ? 'text-chart-3' : 'text-muted-foreground'}`}>
                    {isUp ? '+' : ''}{row.changePct.toFixed(2)}%
                  </div>
                  
                  <div className="col-span-1 text-right text-muted-foreground opacity-60 group-hover:opacity-100">{row.dayHighInr.toFixed(2)}</div>
                  <div className="col-span-1 text-right text-muted-foreground opacity-60 group-hover:opacity-100">{row.dayLowInr.toFixed(2)}</div>
                  
                  <div className="col-span-2 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                    {format(parseISO(row.lastUpdated), 'HH:mm:ss')}
                    {isExpanded ? <ChevronUp className="w-4 h-4 opacity-50" /> : <ChevronDown className="w-4 h-4 opacity-50" />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-border/50 bg-background/50 p-4 grid grid-cols-2 gap-8 shadow-inner">
                    <CalculationDetail row={row} />
                    <PriceChart materialId={row.materialId} city={city} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CalculationDetail({ row }: { row: PriceRow }) {
  const c = row.calcDetail;
  
  return (
    <div className="space-y-4">
      <div className="text-xs uppercase tracking-widest text-primary font-bold border-b border-border/50 pb-2">
        Calculation Detail
      </div>
      
      <div className="space-y-2 font-mono text-xs">
        {row.type === 'non_ferrous' ? (
          <>
            <CalcRow label="LME Base Price (USD)" value={c.lmePriceUsd ? `$${c.lmePriceUsd.toFixed(2)}` : '---'} />
            <CalcRow label="Forex Rate (USD/INR)" value={c.forexRate ? `₹${c.forexRate.toFixed(4)}` : '---'} />
            <div className="w-full h-px bg-border/30 my-1" />
            <CalcRow label="Base Rate (INR)" value={c.baseRateInr ? `₹${c.baseRateInr.toFixed(2)}` : '---'} />
            <CalcRow label="Grade Discount Factor" value={c.gradeDiscountFactor ? `${(c.gradeDiscountFactor * 100).toFixed(2)}%` : '---'} />
            <CalcRow label="Local Adjustment" value={c.localAdjustmentInr ? `₹${c.localAdjustmentInr > 0 ? '+' : ''}${c.localAdjustmentInr.toFixed(2)}` : '---'} />
          </>
        ) : (
          <>
            <CalcRow label="Mandi Reference Rate" value={c.mandiReferenceRateInr ? `₹${c.mandiReferenceRateInr.toFixed(2)}` : '---'} />
            <CalcRow label="Grade Spread" value={c.gradeSpreadInr ? `₹${c.gradeSpreadInr > 0 ? '+' : ''}${c.gradeSpreadInr.toFixed(2)}` : '---'} />
            <CalcRow label="IF Demand Premium" value={c.ifDemandPremiumInr ? `₹${c.ifDemandPremiumInr > 0 ? '+' : ''}${c.ifDemandPremiumInr.toFixed(2)}` : '---'} />
            <CalcRow label="Logistics Cost" value={c.logisticsCostInr ? `₹${c.logisticsCostInr > 0 ? '+' : ''}${c.logisticsCostInr.toFixed(2)}` : '---'} />
          </>
        )}
        <div className="w-full h-px bg-border/50 my-2" />
        <div className="flex justify-between items-center text-sm font-bold">
          <span className="text-foreground">Final Derived Rate</span>
          <span className="text-primary">₹{row.rateInrPerKg.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

function CalcRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center text-muted-foreground hover:text-foreground transition-colors">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function SourceBadge({ source }: { source: PriceRowPriceSource }) {
  const isLive = source === 'live';
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest border ${
      isLive
        ? 'border-chart-2/50 text-chart-2 bg-chart-2/10'
        : 'border-yellow-500/40 text-yellow-500/80 bg-yellow-500/5'
    }`}>
      <span className={`w-1 h-1 rounded-full ${isLive ? 'bg-chart-2 animate-pulse' : 'bg-yellow-500/60'}`} />
      {isLive ? 'LIVE' : 'REF'}
    </span>
  );
}

function PriceChart({ materialId, city }: { materialId: number; city: string }) {
  const [days, setDays] = useState(30);
  
  const { data: history, isLoading } = useGetPriceHistory(materialId, city, days);

  const formattedData = useMemo(() => {
    if (!history) return [];
    return history.map(p => ({
      date: format(parseISO(p.recordedAt), 'MMM dd'),
      fullDate: format(parseISO(p.recordedAt), 'MMM dd, yyyy HH:mm'),
      price: p.priceInrPerKg
    })).reverse(); // oldest first usually for charts
  }, [history]);

  // Dynamically set Y-axis domain to make chart look better
  const domain = useMemo(() => {
    if (!formattedData.length) return ['auto', 'auto'];
    const min = Math.min(...formattedData.map(d => d.price));
    const max = Math.max(...formattedData.map(d => d.price));
    const padding = (max - min) * 0.1 || max * 0.05;
    return [Math.max(0, min - padding), max + padding];
  }, [formattedData]);

  return (
    <div className="space-y-4 flex flex-col h-full">
      <div className="flex items-center justify-between border-b border-border/50 pb-2">
        <div className="text-xs uppercase tracking-widest text-primary font-bold">
          Price Trend
        </div>
        <div className="flex gap-1 bg-muted/30 p-0.5 rounded-sm border border-border">
          <button 
            className={`px-2 py-0.5 text-[10px] uppercase ${days === 7 ? 'bg-background text-primary border border-border shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setDays(7)}
          >
            7D
          </button>
          <button 
            className={`px-2 py-0.5 text-[10px] uppercase ${days === 30 ? 'bg-background text-primary border border-border shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setDays(30)}
          >
            30D
          </button>
        </div>
      </div>
      
      <div className="flex-1 min-h-[160px] w-full relative">
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-xs uppercase">
            Loading Chart...
          </div>
        ) : !formattedData.length ? (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-xs uppercase opacity-50">
            No Data Available
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={formattedData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} 
                tickLine={false} 
                axisLine={false} 
                minTickGap={20}
              />
              <YAxis 
                domain={domain as any} 
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} 
                tickLine={false} 
                axisLine={false}
                tickFormatter={(val) => `₹${val.toFixed(0)}`}
                width={50}
              />
              <RechartsTooltip 
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-card border border-border p-2 shadow-xl text-xs">
                        <div className="text-muted-foreground mb-1">{payload[0].payload.fullDate}</div>
                        <div className="font-bold text-primary text-sm">₹{Number(payload[0].value).toFixed(2)}</div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area 
                type="monotone" 
                dataKey="price" 
                stroke="hsl(var(--primary))" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorPrice)" 
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
