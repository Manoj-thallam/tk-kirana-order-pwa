import React, {useState} from 'react';
import {Check, NotebookPen, Plus} from 'lucide-react';

interface CustomItemBoxProps {
  onAddCustomItem: (name: string, quantityText: string) => void;
}

export const CustomItemBox: React.FC<CustomItemBoxProps> = ({onAddCustomItem}) => {
  const [itemName, setItemName] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = itemName.trim();
    if (!trimmed) return;
    onAddCustomItem(trimmed, quantityText.trim() || '1 Pack / Req.');
    setItemName('');
    setQuantityText('');
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
  };

  return (
    <section
      id="custom-item-box"
      className="mt-10 rounded-2xl bg-white border border-stone-200 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
          <NotebookPen className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base sm:text-lg font-bold text-stone-900">
            Custom Item / ఇతర సరుకులు
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
            Can’t find something in the list? Type any grocery item in Telugu or English and we’ll pack it for you.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <div className="sm:col-span-6">
          <label
            htmlFor="custom-item-name"
            className="block text-xs font-semibold text-stone-700 mb-1"
          >
            Item Name (సరుకు పేరు)
          </label>
          <input
            id="custom-item-name"
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="ఉదా: కొబ్బరికాయలు, అగర్బత్తి, Coconuts, Maggi..."
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        <div className="sm:col-span-3">
          <label
            htmlFor="custom-item-qty"
            className="block text-xs font-semibold text-stone-700 mb-1"
          >
            Quantity (పరిమాణం)
          </label>
          <input
            id="custom-item-qty"
            type="text"
            value={quantityText}
            onChange={(e) => setQuantityText(e.target.value)}
            placeholder="e.g. 2 pcs, 500g"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        <div className="sm:col-span-3 flex items-end">
          <button
            type="submit"
            disabled={!itemName.trim()}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] active:scale-[0.98] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" strokeWidth={2.5} />
                <span>Added! (చేర్చబడింది)</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
};
