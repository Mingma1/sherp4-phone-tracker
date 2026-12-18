import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  AlertTriangle,
  CheckCircle2,
  Battery,
  Image as ImageIcon,
  Save,
  X,
  UploadCloud,
  Camera,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Part, Phone } from '../types';
import { cloudinaryImage } from '../lib/cloudinary';
import { firestoreErrorMessage } from '../lib/firestoreErrors';
import { db, collection, addDoc, updateDoc, deleteDoc, doc, deleteField } from '../services/firebase';
import { uploadPhoneImage } from '../services/imageUpload';
import { toast } from 'react-hot-toast';

interface PartsInventoryProps {
  parts: Part[];
  phones: Phone[];
  initialSourcePhoneId?: string;
  onAutoClose?: () => void;
}

function phoneSuffix(phone: Phone): string {
  return (phone.imei || phone.serialNumber || '').slice(-8);
}

function phoneLabel(phone: Phone): string {
  const suffix = phoneSuffix(phone);
  return suffix ? `${phone.model} · ${suffix}` : phone.model;
}

export default function PartsInventory({ parts, phones, initialSourcePhoneId, onAutoClose }: PartsInventoryProps) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<Part | null>(null);
  const [deletingPart, setDeletingPart] = useState<Part | null>(null);
  const [formData, setFormData] = useState<Partial<Part>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Auto-open add modal when a source phone ID is provided externally.
  useEffect(() => {
    if (initialSourcePhoneId) {
      setFormData({ status: 'In Stock', sourcePhoneId: initialSourcePhoneId });
      setIsAddModalOpen(true);
    }
  }, [initialSourcePhoneId]);

  const categories = ['Display', 'Battery', 'Cable', 'Motherboard', 'Camera', 'Speaker', 'Charging Port', 'Other'];
  const conditions = ['New', 'Tested-Working', 'Untested', 'For-Scrap'];
  const statuses = ['In Stock', 'Used', 'Reserved', 'Sold', 'Scrapped'];

  const openAdd = () => {
    setFormData({ status: 'In Stock' });
    setEditingPart(null);
    setIsAddModalOpen(true);
  };

  const openEdit = (part: Part) => {
    setEditingPart(part);
    setFormData({ ...part });
    setIsAddModalOpen(true);
  };

  const close = () => {
    setIsAddModalOpen(false);
    setEditingPart(null);
    setFormData({});
    onAutoClose?.();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const downloadURL = await uploadPhoneImage(file);
      setFormData(prev => ({ ...prev, imageUrl: downloadURL }));
      toast.success('Image uploaded');
    } catch (err) {
      console.error('Upload failed', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      toast.error(`Upload failed: ${errMsg}`);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    const name = (formData.name || '').trim();
    if (!name) {
      toast.error('Enter a part name.');
      return;
    }

    setIsSaving(true);
    try {
      const values: Partial<Part> = {
        name,
        category: (formData.category || '').trim() || 'Other',
        condition: (formData.condition || '').trim() || 'Untested',
        status: formData.status || 'In Stock',
        sourcePhoneId: formData.sourcePhoneId || undefined,
        compatibleModels:
          formData.compatibleModels && formData.compatibleModels.length > 0
            ? formData.compatibleModels
            : undefined,
        imageUrl: formData.imageUrl || undefined,
        remarks: formData.remarks || undefined,
      };

      if (editingPart) {
        // Send cleared optional fields as deletes so removals actually stick.
        const payload: Record<string, unknown> = { updatedAt: Date.now() };
        for (const [key, value] of Object.entries(values)) {
          payload[key] = value === undefined ? deleteField() : value;
        }
        await updateDoc(doc(db, 'parts', editingPart.id), payload);
        toast.success('Part updated');
      } else {
        const payload = Object.fromEntries(
          Object.entries(values).filter(([, value]) => value !== undefined),
        );
        await addDoc(collection(db, 'parts'), {
          ...payload,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        toast.success('Part added');
      }
      close();
    } catch (err) {
      toast.error(firestoreErrorMessage(err, 'Could not save part.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'parts', id));
      toast.success('Part deleted');
    } catch (err) {
      toast.error(firestoreErrorMessage(err, 'Could not delete part.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPart) return;
    await handleDelete(deletingPart.id);
    setDeletingPart(null);
  };

  return (
    <div className="mt-6 space-y-5">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <Battery className="w-5 h-5 text-blue-500" />
          <h2 className="text-base font-bold uppercase tracking-wider text-white/60">
            Parts Inventory
          </h2>
        </div>
        <span className="text-sm font-mono bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full border border-blue-500/20">
          {parts.length} Items
        </span>
      </div>

      <button
        onClick={openAdd}
        className="w-full max-w-xs py-3 bg-blue-500 hover:bg-blue-400 rounded-xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer font-black text-black text-xs uppercase tracking-wider font-display"
      >
        <Plus className="w-4 h-4 stroke-[3]" /> Add Part
      </button>

      {parts.length === 0 ? (
        <div className="border border-dashed border-white/10 rounded-2xl p-10 flex flex-col items-center text-center">
          <ImageIcon className="w-8 h-8 text-white/10 mb-3" />
          <p className="text-sm font-bold text-white/60">No parts in inventory</p>
          <p className="text-xs text-white/30 mt-1 max-w-xs leading-relaxed">
            Add displays, batteries, cables, and other harvested parts here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {parts.map((part) => (
            <motion.div
              key={part.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={() => openEdit(part)}
              className="group relative bg-white/[0.04] border border-white/[0.08] rounded-2xl overflow-hidden p-3 flex flex-col cursor-pointer hover:bg-white/[0.07] hover:border-white/15 transition-all"
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[9px] uppercase font-black px-1.5 py-0.5 rounded-md backdrop-blur-md ${
                  part.category === 'Display' ? 'bg-blue-500 text-black' :
                  part.category === 'Battery' ? 'bg-amber-500 text-black' :
                  part.category === 'Screen' ? 'bg-purple-500 text-white' :
                  'bg-white/10 text-white/40'
                }`}>
                  {part.category}
                </span>
                <span className={`text-[9px] font-black ${
                  part.condition === 'New' ? 'text-emerald-400' :
                  part.condition === 'Tested-Working' ? 'text-blue-400' :
                  part.condition === 'Untested' ? 'text-amber-400' :
                  'text-red-400'
                }`}>
                  {part.condition}
                </span>
              </div>

              {part.imageUrl && (
                <div className="relative w-full aspect-[4/3] mb-2 rounded-xl overflow-hidden bg-black/30 border border-white/5">
                  <img
                    src={cloudinaryImage(part.imageUrl, 600) ?? part.imageUrl}
                    alt={part.name}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      if (img.parentElement) img.parentElement.style.display = 'none';
                    }}
                  />
                </div>
              )}

              <h3 className="font-bold text-sm sm:text-base leading-tight truncate mb-1">{part.name}</h3>

              {part.sourcePhoneId && (
                <p className="text-[9px] font-mono text-white/25 mt-0.5 uppercase tracking-tight truncate">
                  From: {phones.find((phone) => phone.id === part.sourcePhoneId)?.model || part.sourcePhoneId.slice(-8)}
                </p>
              )}

              {part.compatibleModels && part.compatibleModels.length > 0 && (
                <p className="text-[9px] text-white/30 mt-1 uppercase tracking-tighter truncate">
                  Compatible: {part.compatibleModels.join(', ')}
                </p>
              )}

              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[9px] uppercase font-bold text-white/30 leading-none">
                  {part.status}
                </span>
              </div>

              <div className="mt-3 flex gap-1.5">
                <button
                  onClick={(e) => { e.stopPropagation(); openEdit(part); }}
                  className="flex-1 py-2 bg-white/5 border border-white/10 rounded-xl text-[9px] font-black uppercase hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3 h-3 mr-1" /> Edit
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); setDeletingPart(part); }}
                  className="flex-1 py-2 bg-red-500/10 border border-red-500/20 rounded-xl text-[9px] font-black text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3 mr-1" /> Delete
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={close}>
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-8 py-6 border-b border-white/5 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black">{editingPart ? 'Edit Part' : 'Add New Part'}</h2>
              </div>
              <button onClick={close} className="p-2 bg-white/5 rounded-full text-white/40 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-8 py-8 space-y-6 scrollbar-hide">
              <div className="space-y-3">
                <Field
                  label="Part Name"
                  value={formData.name || ''}
                  onChange={v => setFormData(p => ({ ...p, name: v }))}
                  placeholder="e.g. iPhone 15 Display"
                />
                <Field
                  label="Category"
                  value={formData.category || ''}
                  onChange={v => setFormData(p => ({ ...p, category: v }))}
                  placeholder="e.g. Display"
                />
                <Field
                  label="Condition"
                  value={formData.condition || ''}
                  onChange={v => setFormData(p => ({ ...p, condition: v }))}
                  placeholder="e.g. Tested-Working"
                />
                <div className="space-y-2">
                  <label htmlFor="part-source-phone" className="text-[10px] uppercase text-white/30 font-black tracking-widest ml-1 block">
                    Harvested From
                  </label>
                  <select
                    id="part-source-phone"
                    value={formData.sourcePhoneId || ''}
                    onChange={e => setFormData(p => ({ ...p, sourcePhoneId: e.target.value || undefined }))}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-5 text-sm font-bold focus:outline-none focus:border-emerald-500/40 focus:bg-white/[0.08] transition-all [&>option]:bg-[#0a0a0a] [&>option]:text-white"
                  >
                    <option value="">Not linked to a phone</option>
                    {phones.map(phone => (
                      <option key={phone.id} value={phone.id}>
                        {phoneLabel(phone)}
                      </option>
                    ))}
                    {formData.sourcePhoneId && !phones.some(phone => phone.id === formData.sourcePhoneId) && (
                      <option value={formData.sourcePhoneId}>
                        Unknown phone ({formData.sourcePhoneId.slice(-8)})
                      </option>
                    )}
                  </select>
                </div>
                <Field
                  label="Compatible Models"
                  value={formData.compatibleModels ? formData.compatibleModels.join(', ') : ''}
                  onChange={v => setFormData(p => ({ ...p, compatibleModels: v.split(',').map(s => s.trim()).filter(Boolean) }))}
                  placeholder="e.g. iPhone 15, iPhone 15 Pro"
                />
              </div>

              <div className="space-y-3">
                <p className="text-[10px] uppercase text-white/40 font-black tracking-widest ml-1">Part Image</p>
                <div className="flex items-center gap-4">
                  <div className="relative w-24 h-24 shrink-0 rounded-2xl overflow-hidden bg-black/30 border border-white/10 flex items-center justify-center">
                    {formData.imageUrl ? (
                      <img
                        src={cloudinaryImage(formData.imageUrl, 400) ?? formData.imageUrl}
                        alt="Preview"
                        className="w-full h-full object-contain"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.style.display = 'none';
                        }}
                      />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-white/[0.12]" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="flex items-center gap-2 px-4 py-3 bg-white/5 border border-white/10 rounded-2xl hover:border-emerald-500/40 transition-all cursor-pointer group">
                      <Camera className="w-4 h-4 text-white/40 group-hover:text-emerald-500 transition-colors" />
                      <span className="text-xs font-bold text-white/60 group-hover:text-white transition-colors">
                        {isUploading ? 'Uploading...' : 'Upload Photo'}
                      </span>
                      {isUploading && <UploadCloud className="w-4 h-4 text-blue-400 animate-bounce ml-auto" />}
                      <input type="file" className="hidden" onChange={handleImageUpload} accept="image/*" disabled={isUploading} />
                    </label>
                    <p className="text-[9px] text-white/25 ml-1">Optional — photo of the part.</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-[10px] uppercase text-white/40 font-black tracking-widest ml-1">Status</p>
                <div className="flex flex-wrap gap-2">
                  {statuses.map(s => (
                    <button
                      key={s}
                      onClick={() => setFormData(p => ({ ...p, status: s }))}
                      className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                        formData.status === s
                          ? 'bg-emerald-500 text-black'
                          : 'bg-white/5 text-white/40 hover:bg-white/10'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <Field
                  label="Remarks"
                  value={formData.remarks || ''}
                  onChange={v => setFormData(p => ({ ...p, remarks: v }))}
                  placeholder="Notes about this part..."
                />
              </div>
            </div>

            <div className="p-8 bg-black/50 border-t border-white/5 flex gap-4">
              <button
                onClick={close}
                className="flex-1 py-5 bg-white/5 rounded-3xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs"
              >
                <X className="w-4 h-4" /> Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="flex-[2] py-5 bg-blue-500 text-black rounded-3xl flex items-center justify-center gap-2 font-black uppercase tracking-widest text-xs shadow-xl shadow-blue-500/20 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-5 h-5" />
                {isSaving ? 'Saving…' : editingPart ? 'Update Part' : 'Add Part'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {deletingPart && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setDeletingPart(null)}>
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] overflow-hidden flex flex-col"
          >
            <div className="px-8 py-6 border-b border-white/5 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black">Delete Part</h2>
                <p className="text-[10px] uppercase text-white/30 font-bold tracking-widest mt-1">{deletingPart.name}</p>
              </div>
              <button onClick={() => setDeletingPart(null)} className="p-2 bg-white/5 rounded-full text-white/40 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="flex-1 px-8 py-8">
              <p className="text-white/40 text-sm mb-6">
                Are you sure you want to delete "{deletingPart.name}"? This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button onClick={() => setDeletingPart(null)} className="flex-1 py-4 bg-white/5 rounded-xl text-white/40 hover:text-white transition-colors font-black uppercase text-[10px]">
                  Cancel
                </button>
                <button onClick={handleConfirmDelete} className="flex-1 py-4 bg-red-500 text-black rounded-xl font-black uppercase text-[10px] hover:bg-red-500/80 transition-colors">
                  Delete
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  icon,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="space-y-2 group">
      <label htmlFor={label.replace(/\s+/g, '-').toLowerCase()} className="text-[10px] uppercase text-white/30 font-black tracking-widest ml-1 transition-colors group-focus-within:text-emerald-500 block">
        {label}
      </label>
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
