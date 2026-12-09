import { Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";

interface Props {
  ariaLabel: string;
  onConfirmDelete: () => void;
}

export function ConfirmDeleteButton({ ariaLabel, onConfirmDelete }: Props): ReactElement {
  const [armed, setArmed] = useState(false);

  if (armed) {
    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            setArmed(false);
            onConfirmDelete();
          }}
          className="rounded-lg bg-[#D96B43] px-2 py-0.5 text-[11px] font-extrabold text-white"
        >
          确认删
        </button>
        <button
          type="button"
          onClick={() => setArmed(false)}
          className="rounded-lg bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-bold text-[#68594B]"
        >
          取消
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={() => setArmed(true)}
      className="rounded-lg p-1.5 text-[#68594B] hover:bg-[#FFF5EE] hover:text-[#D96B43]"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
