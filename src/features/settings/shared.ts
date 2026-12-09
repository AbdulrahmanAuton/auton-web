/** Hairlines inset under each ListRow (as in the ListRow gallery): a border on the rounded row would curve at the corners. */
export const LIST = "m-0 w-full list-none p-0 [&>li]:relative [&>li:not(:last-child)]:after:pointer-events-none [&>li:not(:last-child)]:after:absolute [&>li:not(:last-child)]:after:inset-x-s4 [&>li:not(:last-child)]:after:bottom-0 [&>li:not(:last-child)]:after:h-px [&>li:not(:last-child)]:after:bg-line-default [&>li:not(:last-child)]:after:content-['']";

/** Settings rows: label column and control column, stacked on phones. */
export const ROWS = 'flex max-w-[760px] flex-col gap-s5';

export const ahead = (days: number) => new Date(Date.now() + days * 864e5).toISOString();
