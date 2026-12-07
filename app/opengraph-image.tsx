
import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 90,
          background: '#0b0d12',
          color: '#ffffff',
        }}
      >
        <div
          style={{
            color: '#a78bfa',
            fontSize: 35,
            fontWeight: 700,
            marginBottom: 55,
          }}
        >
          KEN'S-WORLD.
        </div>

        <div
          style={{
            fontSize: 76,
            fontWeight: 700,
            lineHeight: 1.1,
          }}
        >
          Ideas without
          <br />
          boundaries.
        </div>

        <div
          style={{
            fontSize: 26,
            color: '#a9a5b6',
            marginTop: 45,
          }}
        >
          Technology · Creativity · Stories
        </div>
      </div>
    ),
    size
  );
}
