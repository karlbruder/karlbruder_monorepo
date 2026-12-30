export const MonomachiaIdentity = ({ copy, prefix, heading: Heading = 'strong', decorative = false }) => (
  <div className={`${prefix}-identity`}>
    <img className={`${prefix}-logo`} src="/monomachia/logo.svg" alt={decorative ? '' : 'Monomachia Karlbrüder'} />
    <div className={`${prefix}-title`}>
      <Heading>{copy.eventName}</Heading>
      <p className={`${prefix}-brand`}>{copy.organizer}</p>
    </div>
  </div>
);

export const MonomachiaPoster = ({ copy, prefix, decorative = false }) => (
  <div className={`${prefix}-poster-wrap`} id={decorative ? undefined : 'anuncio'} aria-hidden={decorative || undefined}>
    <div className={`${prefix}-poster-shadow`} aria-hidden="true" />
    <figure className={`${prefix}-poster`}>
      <img src="/monomachia/monomarcas.jpg" alt={decorative ? '' : copy.posterAlt} />
      <figcaption>Monomachia · MMXXVII</figcaption>
    </figure>
  </div>
);

export const MonomachiaEventDetails = ({ copy, children }) => (
  <div className="monomachia-hero-copy">
    <p className="monomachia-lead">{copy.eventType}</p>
    <div className="monomachia-date" aria-label={`${copy.registrationDeadline}, ${copy.dateLong}`}>
      <span>{copy.registrationDeadline}</span>
      <strong>{copy.date}</strong>
    </div>
    <div className="monomachia-location">
      <span aria-hidden="true">✦</span>
      {copy.location}
    </div>
    {children}
  </div>
);
