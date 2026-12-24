// Line icons on a 24px grid.
const ICONS={
 gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
 select:'<path d="M5 3.5l14 7.2-6.2 2L10.300 19z"/>',
 hand:'<path d="M8 12.500V6a1.500 1.500 0 013 0v5m0-6.500a1.500 1.500 0 013 0V11m0-5a1.500 1.500 0 013 0v7m0-3.500a1.500 1.500 0 013 0V15a6 6 0 01-6 6h-1.500a6 6 0 01-4.700-2.300L4.300 15a1.600 1.600 0 012.500-2L8 14.300"/>',
 post:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h5"/>',
 note:'<path d="M5 6h14M5 10.500h9M5 15h14M5 19.500h6"/>',
 play:'<path d="M8 5.500v13l10.500-6.500z"/>',
 up:'<path d="M7 14l5-5 5 5"/>',
 check:'<path d="M5.500 12.500l4.300 4.300L18.500 8"/>',
 table:'<rect x="4" y="5" width="16" height="14" rx="2.500"/><path d="M4 10h16M10 10v9"/>',
 steps:'<path d="M10 6h10M10 12h10M10 18h10M4.500 6h1M4.500 12h1M4.500 18h1"/>',
 cube:'<path d="M12 3.500l7.500 4.200v8.600L12 20.500l-7.500-4.200V7.700zM4.500 7.700L12 12l7.500-4.300M12 12v8.500"/>',
 topic:'<path d="M9.500 4L7.500 20M16.500 4l-2 16M4.500 9h16M3.500 15h16"/>',
 links:'<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
 board:'<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9.500" r="1.500"/><path d="M4.500 17l4.500-4 3 2.500 4-4.500 4 4"/>',
 map:'<path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.300"/>',
 more:'<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="2.600"/>',
 down:'<path d="M7 10l5 5 5-5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 close:'<path d="M6 6l12 12M18 6L6 18"/>',
 search:'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>',
 sun:'<circle cx="12" cy="12" r="3.800"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>',
 moon:'<path d="M19.500 14.500A8 8 0 019.500 4.500a8 8 0 1010 10z"/>',
 out:'<path d="M8 16L17 7M9.500 7H17v7.500"/>'
};
const icon=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
