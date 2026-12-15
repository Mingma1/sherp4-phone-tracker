import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Save,
  MapPin,
  User,
  Phone as PhoneIcon,
  Tag,
  Zap,
  Link as LinkIcon,
  Smartphone,
  Camera,
  UploadCloud
} from 'lucide-react';
import { parse3uDump } from '../services/parse3uDump';
import { motion, AnimatePresence } from 'motion/react';
import { Phone, DeviceType, AcquisitionType } from '../types';
import { uploadPhoneImage } from '../services/imageUpload';
import { todayISO } from '../lib/dates';
import { toast } from 'react-hot-toast';

interface AddPhoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (phone: Omit<Phone, 'id' | 'createdAt'>) => Promise<void>;
  existingPhones: Phone[];
}

function normalizeImei(value: string): string {
  return value.replace(/\s+/g, '').trim();
}

function emptyForm(): Partial<Phone> {
  return {
    deviceType: 'iPhone',
    acquisitionType: 'Purchase',
    status: 'In Stock',
    buyDate: todayISO(),
  };
}

export default function AddPhoneModal({
  isOpen,
  onClose,
  onSave,
  existingPhones,
}: AddPhoneModalProps) {
  const [step, setStep] = useState(1);
  const [showRawDumpInput, setShowRawDumpInput] = useState(false);
  const [rawDumpText, setRawDumpText] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState<Partial<Phone>>(emptyForm);
  const [deviceType, setDeviceType] = useState<DeviceType>('iPhone');
  const [acquisitionType, setAcquisitionType] = useState<AcquisitionType>('Purchase');

  // Start every new device from a clean form. Without this, the previous
  // device's IMEI, price, and photo leak into the next entry.
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setFormData(emptyForm());
    setDeviceType('iPhone');
    setAcquisitionType('Purchase');
    setShowRawDumpInput(false);
    setRawDumpText('');
    setIsUploading(false);
    setIsSaving(false);
  }, [isOpen]);

  const handleParseRawDump = () => {
    if (!rawDumpText.trim()) return;
    const res = parse3uDump(rawDumpText);
    setFormData(prev => ({
      ...prev,
      model: res.model || prev.model,
      imei: res.imei || prev.imei,
      serialNumber: res.serialNumber || prev.serialNumber,
      batteryHealth: res.batteryHealth || prev.batteryHealth,
      storageCapacity: res.storageCapacity || prev.storageCapacity,
      color: res.color || prev.color,
      diagnosticInfo: {
        ...(prev.diagnosticInfo || {}),
        ...res.diagnosticInfo
      }
    }));
    setShowRawDumpInput(false);
    setRawDumpText('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const downloadURL = await uploadPhoneImage(file);
      setFormData(prev => ({ ...prev, imageUrl: downloadURL }));
    } catch (err) {
      console.error('Upload failed', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      toast.error(`Upload failed: ${errMsg}`);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };


  const validateDevice = (): string | null => {
    const model = (formData.model || '').trim();
    if (!model) return 'Enter the device model.';

    // IMEI required only for phones, not AirPods/Accessories
    if (deviceType === 'iPhone' || deviceType === 'Android') {
      const imei = normalizeImei(formData.imei || '');
      if (!imei) return 'Enter the IMEI. It is required to identify the device.';
      if (!/^\d{14,17}$/.test(imei)) return 'IMEI should be 14–17 digits.';
      if (existingPhones.some((p) => normalizeImei(p.imei || '') === imei)) {
        return `IMEI ${imei} is already in your inventory.`;
      }
    }

    return null;
  };

  const validatePurchase = (): string | null => {
    const price = formData.buyPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      return 'Enter a buy price greater than zero.';
    }
    if (!formData.buyDate) return 'Choose the buy date.';
    return null;
  };

  const goNext = () => {
    const problem = step === 1 ? validateDevice() : step === 2 ? validatePurchase() : null;
    if (problem) {
      toast.error(problem);
      return;
    }
    setStep((current) => current + 1);
  };

  const handleSubmit = async () => {
    const problem = validateDevice() || validatePurchase();
    if (problem) {
      toast.error(problem);
      return;
    }

    setIsSaving(true);
    const finalData = {
      ...formData,
      deviceType,
      acquisitionType,
      model: (formData.model || '').trim(),
      // IMEI only for phones; AirPods/Accessories use serialNumber instead
      ...(deviceType === 'iPhone' || deviceType === 'Android'
        ? { imei: normalizeImei(formData.imei || '') }
        : {}),
      status: formData.status || 'In Stock',
    };

    // Firebase throws an error if any field is undefined.
    Object.keys(finalData).forEach((key) => {
      if (finalData[key as keyof typeof finalData] === undefined) {
        delete finalData[key as keyof typeof finalData];
      }
    });

    try {
      await onSave(finalData as Omit<Phone, 'id' | 'createdAt'>);
      toast.success('Device added to inventory');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save this device.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-8 py-6 border-b border-white/5 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-black">Add New Device</h2>
            <p className="text-[10px] uppercase text-white/30 font-bold tracking-widest mt-1">Step {step} of 3</p>
          </div>
          <button onClick={onClose} className="p-2 bg-white/5 rounded-full text-white/40 hover:text-white transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-8 py-8 space-y-8 scrollbar-hide">
          {step === 1 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
              <div className="space-y-3">
                <p className="text-[10px] uppercase text-white/40 font-black tracking-widest ml-1">Phone Image</p>
                <div className="flex items-center gap-4">
                  <div className="relative w-24 h-24 shrink-0 rounded-2xl overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center">
                    {formData.imageUrl ? (
                      <img
                        src={formData.imageUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Smartphone className="w-7 h-7 text-white/[0.12]" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    {/* File upload button */}
                    <label className="flex items-center gap-2 px-4 py-3 bg-white/5 border border-white/10 rounded-2xl hover:border-emerald-500/40 transition-all cursor-pointer group">
                      <Camera className="w-4 h-4 text-white/40 group-hover:text-emerald-500 transition-colors" />
                      <span className="text-xs font-bold text-white/60 group-hover:text-white transition-colors">
                        {isUploading ? 'Uploading...' : 'Upload Photo'}
                      </span>
                      {isUploading && <UploadCloud className="w-4 h-4 text-blue-400 animate-bounce ml-auto" />}
                      <input type="file" className="hidden" onChange={handleImageUpload} accept="image/*" disabled={isUploading} />
                    </label>
                    {/* URL fallback */}
                    <div className="relative group">
                      <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-emerald-500 transition-colors" />
                      <input
                        type="url"
                        value={formData.imageUrl || ''}
                        onChange={(e) => setFormData(p => ({ ...p, imageUrl: e.target.value }))}
                        placeholder="Or paste image URL…"
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-5 text-xs font-bold focus:outline-none focus:border-emerald-500/40 focus:bg-white/[0.08] transition-all"
                      />
                    </div>
                    <p className="text-[9px] text-white/25 ml-1">Optional — leave blank to use a placeholder.</p>
                  </div>
                </div>
              </div>


              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white/20 ml-1">Device Type</h3>
                  <div className="flex flex-wrap gap-2">
                    {(['iPhone', 'Android', 'AirPods', 'Accessory'] as const).map(dt => (
                      <button
                        key={dt}
                        onClick={() => setDeviceType(dt)}
                        className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                          deviceType === dt
                            ? 'bg-emerald-500 text-black'
                            : 'bg-white/5 text-white/40 hover:bg-white/10'
                        }`}
                      >
                        {dt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white/20 ml-1">How Acquired</h3>
                  <div className="flex flex-wrap gap-2">
                    {(['Purchase', 'Exchange', 'Trade-in', 'Gift'] as const).map(at => (
                      <button
                        key={at}
                        onClick={() => setAcquisitionType(at)}
                        className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                          acquisitionType === at
                            ? 'bg-blue-500 text-black'
                            : 'bg-white/5 text-white/40 hover:bg-white/10'
                        }`}
                      >
                        {at}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white/20 ml-1">3uTools Auto-Fill</h3>
                  <button
                    onClick={() => setShowRawDumpInput(s => !s)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Auto-Fill from 3uTools Dump</span>
                  </button>
                </div>

                {showRawDumpInput && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-white/5 border border-emerald-500/30 p-4 rounded-3xl space-y-3 overflow-hidden">
                    <p className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">Paste raw text output from 3uTools / iMazing device info:</p>
                    <textarea
                      value={rawDumpText}
                      onChange={e => setRawDumpText(e.target.value)}
                      placeholder="ActivationState Activated&#10;DeviceName Mingma's iPhone&#10;ProductType iPhone15,3..."
                      className="w-full h-32 bg-black/50 border border-white/10 rounded-2xl p-3 text-xs font-mono text-white/80 focus:outline-none focus:border-emerald-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setShowRawDumpInput(false)} className="px-3 py-2 bg-white/5 text-white/60 font-bold uppercase text-[10px] rounded-xl hover:bg-white/10 transition-colors cursor-pointer">Cancel</button>
                      <button onClick={handleParseRawDump} className="px-4 py-2 bg-emerald-500 text-black font-black uppercase text-[10px] rounded-xl hover:bg-emerald-400 transition-colors cursor-pointer flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Apply Extracted Data
                      </button>
                    </div>
                  </motion.div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <Field label="Model" value={formData.model} onChange={v => setFormData(p => ({ ...p, model: v }))} placeholder="e.g. iPhone 15 Pro" />
                  {deviceType === 'iPhone' || deviceType === 'Android' ? (
                    <Field label="IMEI" value={formData.imei} onChange={v => setFormData(p => ({ ...p, imei: v }))} placeholder="15 Digit Number" />
                  ) : (
                    <Field label="Serial No" value={formData.serialNumber} onChange={v => setFormData(p => ({ ...p, serialNumber: v }))} />
                  )}
                  <Field label="Storage" value={formData.storageCapacity} onChange={v => setFormData(p => ({ ...p, storageCapacity: v }))} placeholder="e.g. 256GB" />
                  <Field label="Battery Health" value={formData.batteryHealth?.toString()} onChange={v => setFormData(p => ({ ...p, batteryHealth: v ? parseInt(v) : undefined }))} type="number" />
                  <Field label="Color" value={formData.color} onChange={v => setFormData(p => ({ ...p, color: v }))} />
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
              <InputGroup label="Purchase Details">
                <div className="grid grid-cols-2 gap-4">
                   <Field label="Buy Price" value={formData.buyPrice?.toString()} onChange={v => setFormData(p => ({ ...p, buyPrice: v ? parseFloat(v) : undefined }))} type="number" />
                  <Field label="Buy Date" value={formData.buyDate} onChange={v => setFormData(p => ({ ...p, buyDate: v }))} type="date" />
                </div>
                <div className="mt-4 space-y-4">
                  <Field label="Buy Location" value={formData.buyLocation} onChange={v => setFormData(p => ({ ...p, buyLocation: v }))} icon={<MapPin className="w-4 h-4" />} />
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Seller Name" value={formData.sellerName} onChange={v => setFormData(p => ({ ...p, sellerName: v }))} icon={<User className="w-4 h-4" />} />
                    <Field label="Seller Number" value={formData.sellerNumber} onChange={v => setFormData(p => ({ ...p, sellerNumber: v }))} icon={<PhoneIcon className="w-4 h-4" />} />
                  </div>
                </div>
              </InputGroup>

              {(acquisitionType === 'Exchange' || acquisitionType === 'Trade-in') && (
                <div className="bg-white/[0.02] border border-white/5 p-6 rounded-3xl">
                  <p className="text-[10px] uppercase text-white/20 font-black tracking-widest mb-4">Exchange Details</p>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Exchanged With" value={formData.exchangeWith} onChange={v => setFormData(p => ({ ...p, exchangeWith: v }))} placeholder="e.g. iPhone 12" />
                    <Field label="Exchange Value" value={formData.exchangeValue?.toString()} onChange={v => setFormData(p => ({ ...p, exchangeValue: v ? parseFloat(v) : undefined }))} type="number" />
                  </div>
                </div>
              )}

              <div className="bg-white/[0.02] border border-white/5 p-6 rounded-3xl">
                <p className="text-[10px] uppercase text-white/20 font-black tracking-widest mb-4">Loan from Mother</p>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Loan Amount (रु)" value={formData.loanAmount?.toString() || ''} onChange={v => setFormData(p => ({ ...p, loanAmount: v ? parseFloat(v) : undefined }))} type="number" placeholder="0 if no loan" />
                  <Field label="Loan Date" value={formData.loanDate || ''} onChange={v => setFormData(p => ({ ...p, loanDate: v }))} type="date" />
                </div>
                <Field label="Lender" value={formData.loanFrom || 'Mother'} onChange={v => setFormData(p => ({ ...p, loanFrom: v }))} placeholder="e.g. Mother" />
              </div>

              <div className="bg-white/[0.02] border border-white/5 p-6 rounded-3xl">
                <p className="text-[10px] uppercase text-white/20 font-black tracking-widest mb-4">Initial Condition / Remarks</p>
                <textarea 
                  className="w-full bg-transparent border-none focus:ring-0 text-sm font-medium placeholder:text-white/10 min-h-[100px]"
                  placeholder="Scratches, screen replacement, missing parts..."
                  value={formData.remarks}
                  onChange={(e) => setFormData(p => ({ ...p, remarks: e.target.value }))}
                />
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
              <div className="bg-white/5 p-6 rounded-3xl border border-white/10 flex items-center justify-between">
                <div>
                  <p className="text-xs text-white/40 font-bold mb-1">Set Device Status</p>
                  <p className="text-lg font-black">{formData.status}</p>
                </div>
                <div className="flex flex-wrap gap-2 justify-end">
                  {(['In Stock', 'Personal Use', 'On Sale'] as const).map(s => (
                    <button
                      key={s}
                      onClick={() => setFormData(p => ({ ...p, status: s }))}
                      className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                        formData.status === s
                          ? s === 'In Stock' ? 'bg-emerald-500 text-black'
                          : s === 'Personal Use' ? 'bg-purple-500 text-white'
                          : 'bg-amber-500 text-black'
                          : 'bg-white/5 text-white/40'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <InputGroup label="Optional: Pre-sale Pricing">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Expected Sell Price" value={formData.sellPrice?.toString()} onChange={v => setFormData(p => ({ ...p, sellPrice: v ? parseFloat(v) : undefined }))} type="number" />
                  <Field label="Location (Preferred)" value={formData.sellLocation} onChange={v => setFormData(p => ({ ...p, sellLocation: v }))} icon={<Tag className="w-4 h-4" />} />
                </div>
                <div className="grid grid-cols-2 gap-4 mt-3">
                  <Field label="Commission to Mother (रु)" value={formData.commissionAmount?.toString() || '1000'} onChange={v => setFormData(p => ({ ...p, commissionAmount: v ? parseFloat(v) : 1000 }))} type="number" />
                </div>
              </InputGroup>

              <div className="bg-emerald-500/10 border border-emerald-500/20 p-8 rounded-[3rem] text-center">
                <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-10 h-10 text-black" />
                </div>
                <h3 className="text-xl font-black text-emerald-400">Ready to save</h3>
                <p className="text-sm text-white/40 mt-2 font-medium">Double check IMEI and Price before finalizing.</p>
              </div>
            </motion.div>
          )}
        </div>

        <div className="p-8 bg-black/50 border-t border-white/5 flex gap-4">
          {step > 1 && (
            <button 
              onClick={() => setStep(s => s - 1)}
              className="flex-1 py-5 bg-white/5 rounded-3xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          )}
          
          {step < 3 ? (
            <button
              onClick={goNext}
              className="flex-[2] py-5 bg-white text-black rounded-3xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs shadow-xl shadow-white/10 active:scale-95 transition-transform"
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={isSaving || isUploading}
              className="flex-[2] py-5 bg-emerald-500 text-black rounded-3xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs shadow-xl shadow-emerald-500/20 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-5 h-5" />
              {isSaving ? 'Saving…' : 'Save Inventory'}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function InputGroup({ label, children }: { label: string, children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-black uppercase tracking-[0.2em] text-white/20 ml-1">{label}</h3>
      {children}
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = 'text', icon }: { 
  label: string, 
  value?: string, 
  onChange: (v: string) => void, 
  placeholder?: string,
  type?: string,
  icon?: React.ReactNode
}) {
  return (
    <div className="space-y-2 group">
      <label htmlFor={label.replace(/\s+/g, '-').toLowerCase()} className="text-[10px] uppercase text-white/30 font-black tracking-widest ml-1 transition-colors group-focus-within:text-emerald-500 block">{label}</label>
      <div className="relative">
        {icon && <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-emerald-500">{icon}</div>}
        <input 
          id={label.replace(/\s+/g, '-').toLowerCase()}
          name={label.replace(/\s+/g, '-').toLowerCase()}
          type={type}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full bg-white/5 border border-white/10 rounded-2xl py-4 ${icon ? 'pl-12' : 'px-5'} pr-5 text-sm font-bold focus:outline-none focus:border-emerald-500/40 focus:bg-white/[0.08] transition-all`}
        />
      </div>
    </div>
  );
}
