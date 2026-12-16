import React, { useState } from 'react';
import { Trip } from '../data/tripApi';

/** 旅行的圓形封面；沒有圖片或圖片打不開時顯示名稱第一個字。 */
export const TripCover: React.FC<{ trip: Trip }> = ({ trip }) => {
  const [brokenUrl, setBrokenUrl] = useState('');
  return (
    <span className="w-[55px] h-[55px] sm:w-[60px] sm:h-[60px] rounded-full overflow-hidden bg-[#1f7766] text-white flex items-center justify-center shrink-0 ring-2 ring-[#1f7766]/30">
      {trip.cover && trip.cover !== brokenUrl ? (
        <img
          src={trip.cover}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setBrokenUrl(trip.cover)}
        />
      ) : (
        <span className="font-black text-xl leading-none">{Array.from(trip.name)[0]}</span>
      )}
    </span>
  );
};
