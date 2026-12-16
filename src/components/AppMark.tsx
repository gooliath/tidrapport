/** Appens märke – samma motiv som appikonen (urtavla med grön bock). */
export function AppMark({ size = 64 }: { size?: number }) {
  return <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} width={size} height={size} alt="" className="app-mark" />;
}
