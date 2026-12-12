import { ImageResponse } from 'next/og';

export const alt = 'Atémi — Beauté, soins et accessoires';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OGImage(): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
          height: '100%',
          backgroundColor: '#14110F',
        }}
      >
        <div
          style={{
            fontSize: 132,
            fontStyle: 'italic',
            fontWeight: 700,
            color: '#EFEAE4',
            letterSpacing: -2,
            display: 'flex',
          }}
        >
          Atémi
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 42,
            color: '#FAF8F5',
            display: 'flex',
            textAlign: 'center',
          }}
        >
          Beauté, soins et accessoires
        </div>
        <div
          style={{
            marginTop: 48,
            fontSize: 28,
            color: '#B4683F',
            display: 'flex',
          }}
        >
          Des rituels à composer, des produits à découvrir
        </div>
      </div>
    ),
    size,
  );
}
