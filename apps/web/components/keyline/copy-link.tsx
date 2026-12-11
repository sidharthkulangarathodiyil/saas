'use client';
import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

/** A read-only link with a Copy button, e.g. the agent's public sign-up page. */
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const label = url.replace(/^https?:\/\//, '');
  return (
    <div className="flex h-10 items-stretch overflow-hidden rounded-md border border-input bg-card text-sm shadow-xs">
      <span className="flex min-w-0 flex-1 items-center truncate px-3 text-foreground" title={url}>{label}</span>
      <button type="button" aria-label="Copy link"
        onClick={async () => { await navigator.clipboard.writeText(url).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
        className="inline-flex shrink-0 items-center gap-1.5 border-l border-input px-3 font-medium transition-colors hover:bg-muted">
        {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}{copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
