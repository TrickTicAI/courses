/** Open Graph PNG artwork. The image renderer accepts inline styles and embeds its own font. */
export function SharingCard({
  school,
  title,
  description,
  color,
}: {
  school: string;
  title: string;
  description: string;
  color: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        padding: 72,
        backgroundColor: '#fbf8f1',
        color: '#242720',
        borderInlineStart: '28px solid ' + color,
        fontFamily: 'School',
      }}
    >
      <div style={{ display: 'flex', fontSize: 32, color }}>{school.slice(0, 80)}</div>
      <div style={{ display: 'flex', fontSize: 64, marginTop: 32 }}>{title.slice(0, 105)}</div>
      <div style={{ display: 'flex', fontSize: 28, marginTop: 24 }}>
        {description.slice(0, 175)}
      </div>
    </div>
  );
}
