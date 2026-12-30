import React from 'react';
import { useApp } from '../context/AppContext';

const LABELS = { siteContent: 'page content', products: 'products', zones: 'branches', faqs: 'FAQs' };
const secondary = 'px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50';
const primary = 'px-5 py-2 rounded-xl bg-salama-orange hover:bg-salama-orange-hover text-white text-xs font-bold disabled:opacity-50';
const bar = 'rounded-2xl bg-white dark:bg-slate-900 border border-salama-orange shadow-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3';

export default function AdminPublishBar() {
  const {
    hasPermission, unpublishedKeys, isPublishing, publishChanges, discardChanges,
    oldDraft, loadOldDraft, deleteOldDraft, showConfirm
  } = useApp();

  if (!hasPermission('edit_content') || (!unpublishedKeys.length && !oldDraft)) return null;

  return (
    <div className="sticky top-24 z-30 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
      {unpublishedKeys.length > 0 && (
        <div className={bar} role="status">
          <p className="text-xs text-slate-700 dark:text-slate-200">
            <strong>Not published yet:</strong> {unpublishedKeys.map((key) => LABELS[key]).join(', ')}. Only you can see these changes.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isPublishing}
              onClick={() => showConfirm({
                title: 'Discard your draft?',
                message: 'Your unpublished changes will be lost.',
                confirmText: 'Discard',
                type: 'danger',
                onConfirm: discardChanges
              })}
              className={secondary}
            >
              Discard
            </button>
            <button type="button" disabled={isPublishing} onClick={publishChanges} className={primary}>
              {isPublishing ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </div>
      )}

      {oldDraft && (
        <div className={bar}>
          <p className="text-xs text-slate-700 dark:text-slate-200">
            This browser holds earlier edits that visitors never saw. Load them to check and publish.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => showConfirm({
                title: 'Delete the earlier edits?',
                message: 'They exist only in this browser and cannot be recovered.',
                confirmText: 'Delete',
                type: 'danger',
                onConfirm: deleteOldDraft
              })}
              className={secondary}
            >
              Delete
            </button>
            <button type="button" onClick={loadOldDraft} className={primary}>Load as Draft</button>
          </div>
        </div>
      )}
    </div>
  );
}
