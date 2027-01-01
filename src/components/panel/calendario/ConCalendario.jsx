// The calendar and the rest of its form: one under the other on a phone, side by side on a computer,
// so that what is picked and the button to save it are in sight at once.

import React from 'react';

export default function ConCalendario({ calendario, children }) {
    return (
        <div className="grid items-start gap-x-8 gap-y-4 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
            {calendario}
            <div className="min-w-0 space-y-4">{children}</div>
        </div>
    );
}
