export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex">
      {/* Left panel — hidden on mobile */}
      <div className="hidden lg:flex lg:w-[40%] flex-col justify-between p-12"
        style={{ background: 'linear-gradient(160deg, var(--color-charcoal) 0%, #2D2A26 100%)' }}>
        <div>
          <span
            className="text-2xl font-bold tracking-tight"
            style={{ color: 'var(--color-amber)' }}
          >
            Infex
          </span>
        </div>
        <div className="space-y-4">
          <h2 className="text-3xl font-semibold leading-snug" style={{ color: 'var(--color-cream)' }}>
            Intelligent document ingestion for voice AI agents
          </h2>
          <p style={{ color: 'var(--color-stone)' }} className="text-sm">
            Ingest, index, and retrieve your documents with precision.
          </p>
        </div>
        <p className="text-xs tracking-widest uppercase" style={{ color: '#6B6560' }}>
          infex.ai · EST. 2026
        </p>
      </div>

      {/* Right panel */}
      <div
        className="flex flex-1 lg:w-[60%] items-center justify-center p-6"
        style={{ background: 'var(--color-cream)' }}
      >
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
