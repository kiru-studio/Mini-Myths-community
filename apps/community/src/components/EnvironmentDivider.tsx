export interface EnvironmentDividerProps {
  env: 'news' | 'creators' | 'events';
  kicker: string;
  title?: string;
  crestSrc: string;
  crestWebp?: string;
  crestAvif?: string;
  omitHeadingRole?: boolean;
}

export function EnvironmentDivider({
  env,
  kicker,
  title,
  crestSrc,
  crestWebp,
  crestAvif,
  omitHeadingRole = false,
}: EnvironmentDividerProps) {
  return (
    <header className={`mm-env-header mm-env-header--${env}`}>
      <div className="mm-env-trim" aria-hidden="true" />
      <div className="mm-env-header-inner">
        <div className="mm-env-crest-wrap" aria-hidden="true">
          <picture className="mm-env-crest-pic">
            {crestAvif && <source srcSet={crestAvif} type="image/avif" />}
            {crestWebp && <source srcSet={crestWebp} type="image/webp" />}
            <img
              src={crestSrc}
              alt=""
              width={86}
              height={58}
              decoding="async"
              className="mm-env-crest-img"
            />
          </picture>
        </div>
        <div className="mm-env-label-stack">
          <span className="mm-env-kicker">{kicker}</span>
          {title &&
            (omitHeadingRole ? (
              <p className="mm-display mm-env-title">{title}</p>
            ) : (
              <h2 className="mm-display mm-env-title">{title}</h2>
            ))}
        </div>
      </div>
    </header>
  );
}
