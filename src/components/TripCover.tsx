import React, { useState } from 'react';
import { Trip } from '../data/tripApi';
import './globe.css'; // 郵票的樣式，UI kit 沒有開場畫面也要載入

/** 旅行的圓形封面；沒有圖片或圖片打不開時顯示名稱第一個字。 */
export const TripCover: React.FC<{ trip: Trip; isSmall?: boolean }> = ({ trip, isSmall }) => {
  const [brokenUrl, setBrokenUrl] = useState('');
  return (
    <span className={`${isSmall ? 'w-12 h-12' : 'w-[55px] h-[55px] sm:w-[60px] sm:h-[60px]'} rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-invert text-on-invert`}>
      {trip.cover && trip.cover !== brokenUrl ? (
        <img
          src={trip.cover}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setBrokenUrl(trip.cover)}
        />
      ) : (
        <span className={`${isSmall ? 'font-medium text-body' : 'font-black text-xl'} leading-none`}>{Array.from(trip.name)[0]}</span>
      )}
    </span>
  );
};

/** 選旅行清單用的小郵票：有封面就放照片，沒有就放名稱第一個字。 */
export const TripStamp: React.FC<{ trip: Trip }> = ({ trip }) => {
  const [brokenUrl, setBrokenUrl] = useState('');
  return (
    <span className="trip-stamp" aria-hidden="true">
      <span className="trip-stamp-paper">
        {trip.cover && trip.cover !== brokenUrl ? (
          <img src={trip.cover} alt="" referrerPolicy="no-referrer" onError={() => setBrokenUrl(trip.cover)} />
        ) : (
          <span>{Array.from(trip.name)[0]}</span>
        )}
      </span>
    </span>
  );
};
