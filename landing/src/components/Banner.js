import Carousel from 'react-bootstrap/Carousel';
import Container from 'react-bootstrap/Container';
import { Link } from 'react-router-dom';
import { useTranslation } from './LanguageContext';
import { MonomachiaEventDetails, MonomachiaIdentity, MonomachiaPoster } from './MonomachiaArtwork';
import { monomachiaSponsors } from '../data/monomachiaSponsors';
import '../pages/MonomachiaPage.css';
import './Banner.css';

const photos = [
  '0.jpg',
  '1.jpg',
  '2.jpg',
  '3.jpg',
];

const Banner = () => {
  const { t } = useTranslation();
  const copy = t.monomachia;

  return (
    <Container fluid className='text-center bg-black'>
      <Carousel className="landing-carousel">
        <Carousel.Item>
          <Link
            to="/monomachia"
            className="landing-banner-frame banner-monomachia"
            aria-label={`${copy.eventName} ${copy.organizer}. ${copy.dateLong}, ${copy.location}`}
          >
            <div className="monomachia-hero">
              <MonomachiaIdentity copy={copy} prefix="monomachia-hero" decorative />
              <MonomachiaPoster copy={copy} prefix="monomachia" decorative />
              <MonomachiaEventDetails copy={copy} />
              <div className="banner-sponsors" aria-hidden="true">
                <span className="banner-sponsors-title">{copy.sponsors}</span>
                <div className="banner-sponsors-grid">
                  {monomachiaSponsors.map((sponsor) => (
                    <div className="banner-sponsor-logo" key={sponsor.name}>
                      <img src={sponsor.logo} alt="" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Link>
        </Carousel.Item>
        {photos.map(photo => (
          <Carousel.Item key={photo}>
            <div className="landing-banner-frame">
              <img
                src={process.env.PUBLIC_URL + `/banner/${photo}`}
                className="landing-banner-photo"
                alt={`Karl Bruder Hematology banner ${photo.replace('.jpg', '')}`}
              />
            </div>
          </Carousel.Item>
        ))}
      </Carousel>
    </Container>
  );
};

export default Banner;
