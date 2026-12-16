import React from 'react';
import Modal from './Modal';
import Button from './Button';

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  detail,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  children,
}) {
  return (
    <Modal isOpen={isOpen} onClose={() => !loading && onClose()} title={title}>
      <div className="space-y-4">
        {message && (
          <p className="text-sm text-[#0F1111]/85 dark:text-slate-200">{message}</p>
        )}
        {detail && <p className="text-xs text-[#CC0C39] dark:text-rose-400">{detail}</p>}
        {children}

        <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-700">
          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
