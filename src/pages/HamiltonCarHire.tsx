import CityCarHire from './CityCarHire';

const HamiltonCarHire = () => (
  <CityCarHire
    city="Hamilton"
    region="Waikato"
    slug="/car-hire-hamilton"
    fromPrice="$45"
    searchLocation="17"
    intro="Hamilton drivers cover ground — between the CBD, Te Rapa, Hillcrest and the Waikato Expressway out to Auckland or Tauranga. Our Hamilton rental cars suit short city stays, weekend escapes to Raglan, and longer business trips where a comfortable, fuel-efficient car matters."
    neighbourhoods={['Hamilton CBD', 'Te Rapa', 'Hillcrest', 'Frankton', 'Hamilton East', 'Cambridge']}
  />
);

export default HamiltonCarHire;