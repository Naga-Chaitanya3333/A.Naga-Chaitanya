export interface IndianRegion {
  name: string;
  type: 'State' | 'Union Territory';
  capital: string;
  lat: number;
  lng: number;
  majorCities: { city: string; district: string; lat: number; lng: number }[];
}

export const INDIA_REGIONS: IndianRegion[] = [
  {
    name: 'Andhra Pradesh',
    type: 'State',
    capital: 'Amaravati',
    lat: 16.5062,
    lng: 80.648,
    majorCities: [
      { city: 'Vijayawada', district: 'NTR', lat: 16.5062, lng: 80.648 },
      { city: 'Visakhapatnam', district: 'Visakhapatnam', lat: 17.6868, lng: 83.2185 },
      { city: 'Guntur', district: 'Guntur', lat: 16.3067, lng: 80.4365 },
      { city: 'Tirupati', district: 'Tirupati', lat: 13.6288, lng: 79.4192 },
    ],
  },
  {
    name: 'Arunachal Pradesh',
    type: 'State',
    capital: 'Itanagar',
    lat: 27.0844,
    lng: 93.6053,
    majorCities: [{ city: 'Itanagar', district: 'Papum Pare', lat: 27.0844, lng: 93.6053 }],
  },
  {
    name: 'Assam',
    type: 'State',
    capital: 'Dispur',
    lat: 26.1445,
    lng: 91.7362,
    majorCities: [
      { city: 'Guwahati', district: 'Kamrup Metropolitan', lat: 26.1445, lng: 91.7362 },
      { city: 'Dibrugarh', district: 'Dibrugarh', lat: 27.4728, lng: 94.912 },
    ],
  },
  {
    name: 'Bihar',
    type: 'State',
    capital: 'Patna',
    lat: 25.5941,
    lng: 85.1376,
    majorCities: [
      { city: 'Patna', district: 'Patna', lat: 25.5941, lng: 85.1376 },
      { city: 'Gaya', district: 'Gaya', lat: 24.7914, lng: 85.0002 },
    ],
  },
  {
    name: 'Chhattisgarh',
    type: 'State',
    capital: 'Raipur',
    lat: 21.2514,
    lng: 81.6296,
    majorCities: [
      { city: 'Raipur', district: 'Raipur', lat: 21.2514, lng: 81.6296 },
      { city: 'Bilaspur', district: 'Bilaspur', lat: 22.0797, lng: 82.1409 },
    ],
  },
  {
    name: 'Goa',
    type: 'State',
    capital: 'Panaji',
    lat: 15.4909,
    lng: 73.8278,
    majorCities: [{ city: 'Panaji', district: 'North Goa', lat: 15.4909, lng: 73.8278 }],
  },
  {
    name: 'Gujarat',
    type: 'State',
    capital: 'Gandhinagar',
    lat: 23.0225,
    lng: 72.5714,
    majorCities: [
      { city: 'Ahmedabad', district: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
      { city: 'Surat', district: 'Surat', lat: 21.1702, lng: 72.8311 },
      { city: 'Vadodara', district: 'Vadodara', lat: 22.3072, lng: 73.1812 },
    ],
  },
  {
    name: 'Haryana',
    type: 'State',
    capital: 'Chandigarh',
    lat: 28.4595,
    lng: 77.0266,
    majorCities: [
      { city: 'Gurugram', district: 'Gurugram', lat: 28.4595, lng: 77.0266 },
      { city: 'Faridabad', district: 'Faridabad', lat: 28.4089, lng: 77.3178 },
    ],
  },
  {
    name: 'Himachal Pradesh',
    type: 'State',
    capital: 'Shimla',
    lat: 31.1048,
    lng: 77.1734,
    majorCities: [{ city: 'Shimla', district: 'Shimla', lat: 31.1048, lng: 77.1734 }],
  },
  {
    name: 'Jharkhand',
    type: 'State',
    capital: 'Ranchi',
    lat: 23.3441,
    lng: 85.3096,
    majorCities: [
      { city: 'Ranchi', district: 'Ranchi', lat: 23.3441, lng: 85.3096 },
      { city: 'Jamshedpur', district: 'East Singhbhum', lat: 22.8046, lng: 86.2029 },
    ],
  },
  {
    name: 'Karnataka',
    type: 'State',
    capital: 'Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    majorCities: [
      { city: 'Bengaluru', district: 'Bengaluru Urban', lat: 12.9716, lng: 77.5946 },
      { city: 'Mysuru', district: 'Mysuru', lat: 12.2958, lng: 76.6394 },
      { city: 'Mangaluru', district: 'Dakshina Kannada', lat: 12.9141, lng: 74.856 },
    ],
  },
  {
    name: 'Kerala',
    type: 'State',
    capital: 'Thiruvananthapuram',
    lat: 9.9312,
    lng: 76.2673,
    majorCities: [
      { city: 'Kochi', district: 'Ernakulam', lat: 9.9312, lng: 76.2673 },
      { city: 'Thiruvananthapuram', district: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366 },
    ],
  },
  {
    name: 'Madhya Pradesh',
    type: 'State',
    capital: 'Bhopal',
    lat: 23.2599,
    lng: 77.4126,
    majorCities: [
      { city: 'Bhopal', district: 'Bhopal', lat: 23.2599, lng: 77.4126 },
      { city: 'Indore', district: 'Indore', lat: 22.7196, lng: 75.8577 },
    ],
  },
  {
    name: 'Maharashtra',
    type: 'State',
    capital: 'Mumbai',
    lat: 19.076,
    lng: 72.8777,
    majorCities: [
      { city: 'Mumbai', district: 'Mumbai Suburban', lat: 19.076, lng: 72.8777 },
      { city: 'Pune', district: 'Pune', lat: 18.5204, lng: 73.8567 },
      { city: 'Nagpur', district: 'Nagpur', lat: 21.1458, lng: 79.0882 },
    ],
  },
  {
    name: 'Manipur',
    type: 'State',
    capital: 'Imphal',
    lat: 24.817,
    lng: 93.9368,
    majorCities: [{ city: 'Imphal', district: 'Imphal West', lat: 24.817, lng: 93.9368 }],
  },
  {
    name: 'Meghalaya',
    type: 'State',
    capital: 'Shillong',
    lat: 25.5788,
    lng: 91.8933,
    majorCities: [{ city: 'Shillong', district: 'East Khasi Hills', lat: 25.5788, lng: 91.8933 }],
  },
  {
    name: 'Mizoram',
    type: 'State',
    capital: 'Aizawl',
    lat: 23.7271,
    lng: 92.7176,
    majorCities: [{ city: 'Aizawl', district: 'Aizawl', lat: 23.7271, lng: 92.7176 }],
  },
  {
    name: 'Nagaland',
    type: 'State',
    capital: 'Kohima',
    lat: 25.6751,
    lng: 94.1086,
    majorCities: [{ city: 'Kohima', district: 'Kohima', lat: 25.6751, lng: 94.1086 }],
  },
  {
    name: 'Odisha',
    type: 'State',
    capital: 'Bhubaneswar',
    lat: 20.2961,
    lng: 85.8245,
    majorCities: [
      { city: 'Bhubaneswar', district: 'Khordha', lat: 20.2961, lng: 85.8245 },
      { city: 'Cuttack', district: 'Cuttack', lat: 20.4625, lng: 85.883 },
    ],
  },
  {
    name: 'Punjab',
    type: 'State',
    capital: 'Chandigarh',
    lat: 30.901,
    lng: 75.8573,
    majorCities: [
      { city: 'Ludhiana', district: 'Ludhiana', lat: 30.901, lng: 75.8573 },
      { city: 'Amritsar', district: 'Amritsar', lat: 31.634, lng: 74.8723 },
    ],
  },
  {
    name: 'Rajasthan',
    type: 'State',
    capital: 'Jaipur',
    lat: 26.9124,
    lng: 75.7873,
    majorCities: [
      { city: 'Jaipur', district: 'Jaipur', lat: 26.9124, lng: 75.7873 },
      { city: 'Jodhpur', district: 'Jodhpur', lat: 26.2389, lng: 73.0243 },
    ],
  },
  {
    name: 'Sikkim',
    type: 'State',
    capital: 'Gangtok',
    lat: 27.3389,
    lng: 88.6065,
    majorCities: [{ city: 'Gangtok', district: 'Gangtok', lat: 27.3389, lng: 88.6065 }],
  },
  {
    name: 'Tamil Nadu',
    type: 'State',
    capital: 'Chennai',
    lat: 13.0827,
    lng: 80.2707,
    majorCities: [
      { city: 'Chennai', district: 'Chennai', lat: 13.0827, lng: 80.2707 },
      { city: 'Coimbatore', district: 'Coimbatore', lat: 11.0168, lng: 76.9558 },
      { city: 'Madurai', district: 'Madurai', lat: 9.9252, lng: 78.1198 },
    ],
  },
  {
    name: 'Telangana',
    type: 'State',
    capital: 'Hyderabad',
    lat: 17.385,
    lng: 78.4867,
    majorCities: [
      { city: 'Hyderabad', district: 'Hyderabad', lat: 17.385, lng: 78.4867 },
      { city: 'Warangal', district: 'Hanamkonda', lat: 17.9689, lng: 79.5941 },
    ],
  },
  {
    name: 'Tripura',
    type: 'State',
    capital: 'Agartala',
    lat: 23.8315,
    lng: 91.2868,
    majorCities: [{ city: 'Agartala', district: 'West Tripura', lat: 23.8315, lng: 91.2868 }],
  },
  {
    name: 'Uttar Pradesh',
    type: 'State',
    capital: 'Lucknow',
    lat: 26.8467,
    lng: 80.9462,
    majorCities: [
      { city: 'Lucknow', district: 'Lucknow', lat: 26.8467, lng: 80.9462 },
      { city: 'Kanpur', district: 'Kanpur Nagar', lat: 26.4499, lng: 80.3319 },
      { city: 'Noida', district: 'Gautam Buddha Nagar', lat: 28.5355, lng: 77.391 },
    ],
  },
  {
    name: 'Uttarakhand',
    type: 'State',
    capital: 'Dehradun',
    lat: 30.3165,
    lng: 78.0322,
    majorCities: [{ city: 'Dehradun', district: 'Dehradun', lat: 30.3165, lng: 78.0322 }],
  },
  {
    name: 'West Bengal',
    type: 'State',
    capital: 'Kolkata',
    lat: 22.5726,
    lng: 88.3639,
    majorCities: [
      { city: 'Kolkata', district: 'Kolkata', lat: 22.5726, lng: 88.3639 },
      { city: 'Siliguri', district: 'Darjeeling', lat: 26.7271, lng: 88.3953 },
    ],
  },
  {
    name: 'Andaman and Nicobar Islands',
    type: 'Union Territory',
    capital: 'Port Blair',
    lat: 11.6234,
    lng: 92.7265,
    majorCities: [{ city: 'Port Blair', district: 'South Andaman', lat: 11.6234, lng: 92.7265 }],
  },
  {
    name: 'Chandigarh',
    type: 'Union Territory',
    capital: 'Chandigarh',
    lat: 30.7333,
    lng: 76.7794,
    majorCities: [{ city: 'Chandigarh', district: 'Chandigarh', lat: 30.7333, lng: 76.7794 }],
  },
  {
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'Union Territory',
    capital: 'Daman',
    lat: 20.3974,
    lng: 72.8328,
    majorCities: [{ city: 'Daman', district: 'Daman', lat: 20.3974, lng: 72.8328 }],
  },
  {
    name: 'Delhi (NCT)',
    type: 'Union Territory',
    capital: 'New Delhi',
    lat: 28.6139,
    lng: 77.209,
    majorCities: [
      { city: 'New Delhi', district: 'New Delhi', lat: 28.6139, lng: 77.209 },
      { city: 'Dwarka', district: 'South West Delhi', lat: 28.5921, lng: 77.046 },
    ],
  },
  {
    name: 'Jammu and Kashmir',
    type: 'Union Territory',
    capital: 'Srinagar',
    lat: 34.0837,
    lng: 74.7973,
    majorCities: [
      { city: 'Srinagar', district: 'Srinagar', lat: 34.0837, lng: 74.7973 },
      { city: 'Jammu', district: 'Jammu', lat: 32.7266, lng: 74.857 },
    ],
  },
  {
    name: 'Ladakh',
    type: 'Union Territory',
    capital: 'Leh',
    lat: 34.1526,
    lng: 77.5771,
    majorCities: [{ city: 'Leh', district: 'Leh', lat: 34.1526, lng: 77.5771 }],
  },
  {
    name: 'Lakshadweep',
    type: 'Union Territory',
    capital: 'Kavaratti',
    lat: 10.5667,
    lng: 72.6417,
    majorCities: [{ city: 'Kavaratti', district: 'Lakshadweep', lat: 10.5667, lng: 72.6417 }],
  },
  {
    name: 'Puducherry',
    type: 'Union Territory',
    capital: 'Puducherry',
    lat: 11.9416,
    lng: 79.8083,
    majorCities: [{ city: 'Puducherry', district: 'Puducherry', lat: 11.9416, lng: 79.8083 }],
  },
];

export function getRegionCoordinates(stateName: string, cityName?: string): { lat: number; lng: number } {
  const region = INDIA_REGIONS.find((r) => r.name.toLowerCase() === stateName.trim().toLowerCase());
  if (region) {
    if (cityName) {
      const city = region.majorCities.find((c) => c.city.toLowerCase() === cityName.trim().toLowerCase());
      if (city) return { lat: city.lat, lng: city.lng };
    }
    return { lat: region.lat, lng: region.lng };
  }
  return { lat: 20.5937, lng: 78.9629 }; // India center
}

export function obfuscateCoordinates(lat: number, lng: number): { approxLat: number; approxLng: number } {
  // Rounds coordinates to ~0.02 deg (~2.2 km) to protect donor exact home address privacy
  const clampLat = Math.max(6.5, Math.min(37.5, lat));
  const clampLng = Math.max(68.2, Math.min(97.5, lng));
  return {
    approxLat: Math.round(clampLat * 50) / 50,
    approxLng: Math.round(clampLng * 50) / 50,
  };
}

export function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatIST(value: unknown): string {
  try {
    let date: Date;
    if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      date = (value as { toDate: () => Date }).toDate();
    } else if (typeof value === 'string' || typeof value === 'number') {
      date = new Date(value);
    } else {
      return 'Just now';
    }
    if (Number.isNaN(date.getTime())) return 'Just now';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date) + ' IST';
  } catch {
    return 'Just now';
  }
}
