import React, { useState } from 'react';
import { getOptimizedImageUrl } from '../services/cloudinary';
import defaultSponsorImg from '../assets/default-sponsor.svg';

const SponsorLogo = ({
  sponsor,
  width = '100%',
  height = '100%',
  imageWidth = 300,
  borderRadius = '8px',
  style = {},
  imgStyle = {},
}) => {
  const rawUrl = sponsor?.photo_url || sponsor?.logo_url || '';
  const [failedUrl, setFailedUrl] = useState(null);
  const showCustomImage = Boolean(rawUrl && failedUrl !== rawUrl);

  return (
    <img
      key={showCustomImage ? rawUrl : 'default-sponsor'}
      src={showCustomImage ? getOptimizedImageUrl(rawUrl, imageWidth) : defaultSponsorImg}
      alt={sponsor?.name || 'Tournament Sponsor'}
      onError={() => {
        if (showCustomImage) {
          setFailedUrl(rawUrl);
        }
      }}
      style={{
        width,
        height,
        objectFit: 'contain',
        borderRadius,
        display: 'block',
        ...imgStyle,
        ...style,
      }}
    />
  );
};

export default SponsorLogo;
