import { Palette, X } from 'lucide-react';
import { STATUS_FONTS } from '../../../hooks/useFonts';
import { StatusColorPicker } from '../StatusColorPicker';

export function CreatorTopBar({
  mode,
  bgColor,
  onChangeBgColor,
  fontCss,
  onChangeFontCss,
  colorPickerOpen,
  setColorPickerOpen,
  fontPickerOpen,
  setFontPickerOpen,
  onClose,
}: {
  mode: 'text' | 'audio';
  bgColor: string;
  onChangeBgColor: (color: string) => void;
  fontCss: string;
  onChangeFontCss: (font: string) => void;
  colorPickerOpen: boolean;
  setColorPickerOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  fontPickerOpen: boolean;
  setFontPickerOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  onClose: () => void;
}) {
  return (
    <div className="status-creator__top">
      <div className="status-creator__top-left">
        <div className="status-creator__popover-anchor">
          <button
            type="button"
            className={`status-creator__icon-btn${colorPickerOpen ? ' is-open' : ''}`}
            onClick={() => {
              setFontPickerOpen(false);
              setColorPickerOpen((prev) => !prev);
            }}
            aria-label="Choose background color"
            aria-expanded={colorPickerOpen}
            title="Choose background color"
          >
            <Palette size={18} />
          </button>
          {colorPickerOpen && (
            <div className="status-creator__hsv-wrap" aria-label="Color palette">
              <StatusColorPicker
                value={bgColor}
                onChange={onChangeBgColor}
                onClose={() => setColorPickerOpen(false)}
              />
            </div>
          )}
        </div>

        {mode === 'text' && (
          <div className="status-creator__popover-anchor">
            <button
              type="button"
              className={`status-creator__icon-btn status-creator__font-btn${fontPickerOpen ? ' is-open' : ''}`}
              onClick={() => {
                setColorPickerOpen(false);
                setFontPickerOpen((prev) => !prev);
              }}
              aria-label="Choose font"
              aria-expanded={fontPickerOpen}
              title="Choose font"
            >
              Aa
            </button>
            {fontPickerOpen && (
              <div className="status-creator__popover status-creator__popover--left" role="listbox" aria-label="Font list">
                <div className="status-creator__font-list">
                  {STATUS_FONTS.map((font) => (
                    <button
                      key={font.id}
                      type="button"
                      role="option"
                      aria-selected={fontCss === font.family}
                      className={`status-creator__font-item${fontCss === font.family ? ' is-active' : ''}`}
                      style={{ fontFamily: font.family }}
                      onClick={() => {
                        onChangeFontCss(font.family);
                        setFontPickerOpen(false);
                      }}
                    >
                      {font.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className="status-creator__icon-btn"
        onClick={onClose}
        aria-label="Close status creator"
        title="Close"
      >
        <X size={18} />
      </button>
    </div>
  );
}
