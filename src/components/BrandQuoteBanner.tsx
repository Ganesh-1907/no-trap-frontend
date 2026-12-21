import * as React from "react";

const handshakeOptions = [
  {
    id: "handshake-1",
    label: "Handshake 1",
    src: "/hero/handshake-cutout-1-tight.webp",
    alt: "Service provider and client shaking hands across a warm wooden desk with laptop and kickoff notebook",
    width: 1119,
    height: 649,
  },
  {
    id: "handshake-2",
    label: "Handshake 2",
    src: "/hero/handshake-clean-3-tight.webp",
    alt: "Service provider and client seated at desk shaking hands with Project Launch display",
    width: 1335,
    height: 725,
  },
  {
    id: "handshake-3",
    label: "Handshake 3",
    src: "/hero/handshake.webp",
    alt: "Service provider and client smiling and shaking hands across table with laptop and plant",
    width: 1100,
    height: 593,
  },
];

export function BrandQuoteBanner() {
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  // Continuously cycle through handshake cutout images automatically
  React.useEffect(() => {
    const interval = setInterval(() => {
      setSelectedIndex((prev) => (prev + 1) % handshakeOptions.length);
    }, 3800);

    return () => clearInterval(interval);
  }, []);

  return (
    <section
      id="brand-quote"
      aria-label="The NoTrap promise"
      className="relative w-full overflow-hidden border-t border-[#EAE6DB] bg-background px-6 pt-20 sm:px-8 sm:pt-28 lg:px-10 lg:pt-0"
    >
      {/* Soft color glows behind the subjects (matching provider & client brand tones) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-1/4 h-80 w-80 rounded-full bg-provider-soft blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-client-soft blur-3xl"
      />

      <div className="relative mx-auto grid w-full max-w-[1400px] items-center gap-x-8 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-16 xl:gap-x-12">
        <figure className="text-center lg:text-left">
          <blockquote>
            <p className="font-display text-3xl font-black leading-[1.18] tracking-tight text-foreground sm:text-5xl xl:text-[3.4rem]">
              “Good projects don't need guesswork.
              <br />
              They need{" "}
              <span className="relative inline-block text-provider">
                clear agreements.”
                {/* Hand-drawn underline */}
                <svg
                  className="pointer-events-none absolute -bottom-2 left-0 h-3 w-full select-none text-client sm:-bottom-3 sm:h-4"
                  viewBox="0 0 260 20"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 13C60 4 170 3 257 10C200 16 100 17 28 15"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </p>
          </blockquote>

          <figcaption className="mt-8 sm:mt-10">
            <p className="mx-auto max-w-xl text-lg font-medium leading-relaxed text-muted-foreground sm:text-xl lg:mx-0">
              Define the work. Agree on the changes. Build something great together.
            </p>
            <p className="mt-4 font-display text-base font-bold tracking-wide text-provider">
              The NoTrap way
            </p>
          </figcaption>
        </figure>

        {/* Direct transparent cutout of service provider and client shaking hands — continuously cross-fading, NO box/frame */}
        <div className="relative flex w-full max-w-[620px] items-center justify-center lg:justify-end">
          <div className="relative aspect-[16/10] w-full">
            {handshakeOptions.map((opt, idx) => {
              const isActive = selectedIndex === idx;
              return (
                <img
                  key={opt.id}
                  src={opt.src}
                  alt={opt.alt}
                  width={opt.width}
                  height={opt.height}
                  loading={idx === 0 ? "eager" : "lazy"}
                  decoding="async"
                  draggable={false}
                  className={`absolute inset-0 h-full w-full select-none object-contain object-bottom drop-shadow-[0_20px_35px_rgba(13,21,39,0.18)] transition-opacity duration-1000 ease-in-out ${
                    isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
