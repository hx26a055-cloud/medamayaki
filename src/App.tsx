/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import GameCanvas from './components/GameCanvas';
import { GameState } from './types';
import { sounds } from './audio';
import { Volume2, VolumeX, Settings, ShieldAlert, Cpu, Sparkles, Play, ToggleLeft, ToggleRight, HelpCircle, X, BookOpen, Award } from 'lucide-react';

export default function App() {
  const [gameState, setGameState] = useState<GameState>('start');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [crtFilter, setCrtFilter] = useState<boolean>(true);
  const [autoFire, setAutoFire] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [showHowTo, setShowHowTo] = useState<boolean>(false);

  const toggleMute = () => {
    sounds.playClick();
    const nextVal = !soundMuted;
    setSoundMuted(nextVal);
    sounds.setMute(nextVal);
  };

  const cycleDifficulty = () => {
    sounds.playClick();
    if (gameState === 'playing') {
      const confirmRestart = window.confirm(
        '難易度を変更すると現在のゲームがリセットされます。よろしいですか？'
      );
      if (!confirmRestart) return;
    }
    setDifficulty((prev) => (prev === 'easy' ? 'medium' : prev === 'medium' ? 'hard' : 'easy'));
  };

  return (
    <div className="h-screen w-screen max-h-screen overflow-hidden bg-stone-900 bg-gradient-to-br from-neutral-900 via-stone-950 to-neutral-800 text-neutral-100 flex flex-col justify-between p-2 md:p-4 select-none relative transition-colors duration-300">
      
      {/* 1. COMPACT NAVBAR / HEADER ROW */}
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between bg-neutral-950/40 border border-neutral-800/60 rounded-2xl px-4 py-2 shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-base sm:text-lg animate-pulse">🍳</span>
          <h1 className="text-xs sm:text-sm font-black tracking-wider text-neutral-50 font-sans uppercase">
            目玉焼き <span className="text-orange-400">vs</span> 爪楊枝
          </h1>
        </div>

        {/* Top Control Panel Settings */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Difficulty Button */}
          <button
            onClick={cycleDifficulty}
            className="flex items-center px-2 py-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-lg text-[9px] sm:text-[10px] font-bold text-neutral-200 transition-all"
            title="難易度切り替え"
          >
            <span>LV: </span>
            <span className="text-amber-400 font-extrabold ml-1">
              {difficulty === 'easy' && 'イージー'}
              {difficulty === 'medium' && 'ミディアム'}
              {difficulty === 'hard' && 'ハード'}
            </span>
          </button>

          {/* Sound Mute */}
          <button
            onClick={toggleMute}
            className={`p-1.5 rounded-lg border transition-all ${
              soundMuted
                ? 'bg-neutral-950 border-neutral-800 text-neutral-600'
                : 'bg-orange-500/10 border-orange-500/20 text-orange-400 hover:bg-orange-500/25'
            }`}
            title={soundMuted ? '音量を戻す' : 'ミュート'}
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {/* Auto fire option toggle */}
          <button
            onClick={() => {
              sounds.playClick();
              setAutoFire(!autoFire);
            }}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border transition-all text-[9.5px] font-mono ${
              autoFire 
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:text-neutral-300'
            }`}
            title="オート連射モード"
          >
            <span className="hidden sm:inline">AUTO</span>
            {autoFire ? 'ON' : 'OFF'}
          </button>

          {/* CRT scanline switch */}
          <button
            onClick={() => {
              sounds.playClick();
              setCrtFilter(!crtFilter);
            }}
            className={`p-1.5 rounded-lg border transition-all ${
              crtFilter 
                ? 'bg-teal-500/15 border-teal-500/20 text-teal-400'
                : 'bg-neutral-950 border-neutral-800 text-neutral-500 hover:text-neutral-300'
            }`}
            title="レトロ画質CRTフィルター"
          >
            <span className="text-[9px] font-mono font-bold">CRT</span>
          </button>

          {/* Help & Catalog Drawer Button */}
          <button
            onClick={() => {
              sounds.playClick();
              setShowHowTo(true);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-orange-500 hover:bg-orange-600 active:scale-95 text-white text-[10px] sm:text-xs font-bold rounded-lg shadow-md transition-all shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">遊び方・</span>図鑑
          </button>
        </div>
      </header>

      {/* 2. MAIN CENTER HERO - ZERO SCROLL CONTAINER */}
      <main className="flex-1 w-full flex items-center justify-center min-h-0 py-2">
        <div className="w-full max-w-lg h-full flex flex-col justify-center items-center min-h-0">
          <GameCanvas
            gameState={gameState}
            setGameState={setGameState}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            crtFilter={crtFilter}
            setCrtFilter={setCrtFilter}
            autoFire={autoFire}
            setAutoFire={setAutoFire}
            soundMuted={soundMuted}
            setSoundMuted={setSoundMuted}
          />
        </div>
      </main>

      {/* 3. OPTIONAL HELP & CHARACTER CATALOG DIALOG OVERLAY */}
      {showHowTo && (
        <div id="help-drawer-overlay" className="absolute inset-0 bg-neutral-950/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-lg max-h-[85vh] overflow-y-auto shadow-2xl flex flex-col custom-scrollbar">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-neutral-800 p-5 sticky top-0 bg-neutral-900/95 backdrop-blur z-10">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-orange-400" />
                <h2 className="text-sm font-bold tracking-wider text-neutral-200 uppercase">
                  朝食テーブル戦闘図鑑 & あそびかた
                </h2>
              </div>
              <button
                onClick={() => {
                  sounds.playClick();
                  setShowHowTo(false);
                }}
                className="p-1.5 bg-neutral-950 border border-neutral-800 rounded-xl text-neutral-400 hover:text-neutral-200 transition-all cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-6 text-xs text-neutral-300 leading-relaxed font-sans">
              
              {/* How to play instruction */}
              <div className="space-y-2 bg-neutral-950/50 p-4 rounded-2xl border border-neutral-800/70">
                <h3 className="font-bold text-teal-400 text-xs flex items-center gap-1.5">
                  <span className="text-amber-400">🥢</span> 基本の操作方法 (Controls Guide)
                </h3>
                <p>🥢 <span className="text-neutral-100 font-bold">移動操作</span>: 画面をドラッグ / 指でスライド することで、爪楊枝を滑らかに左右に動かすことができます。キーボードの場合は、<kbd className="px-1 bg-neutral-800 text-neutral-100 rounded text-[10px]">A</kbd> / <kbd className="px-1 bg-neutral-800 text-neutral-100 rounded text-[10px]">D</kbd> or <kbd className="px-1 bg-neutral-800 text-neutral-100 rounded text-[10px]">←</kbd> / <kbd className="px-1 bg-neutral-800 text-neutral-100 rounded text-[10px]">→</kbd> も動作します。</p>
                <p>🔥 <span className="text-neutral-100 font-bold">爪楊枝ショット</span>: 画面のどこかを長押しタッチ、またはキーボードの <kbd className="px-1.5 bg-neutral-800 text-neutral-100 rounded text-[10px]">Space</kbd> キーで連射！ヘッダーの「AUTO」ボタンをONにすると、指を離していても自動で撃ち続けます。</p>
                <p>🍞 <span className="text-neutral-100 font-bold">防壁 (こんがり食パン)</span>: 敵のヨード滴や、下りてくる猛烈な体当たりから一本の爪楊枝を守る。弾が当たるたびに、トーストが次第にカジり取られて消滅していきます。</p>
              </div>

              {/* Character descriptions */}
              <div className="space-y-3.5 pt-2">
                <h3 className="font-black text-rose-400 text-xs tracking-wider border-b border-neutral-800 pb-2 uppercase flex items-center gap-1.5">
                  🍳 襲来卵黄インベーダー軍団 (朝食敵図鑑)
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1 bg-neutral-950/30 p-3 rounded-xl border border-neutral-800/30">
                    <div className="font-bold text-neutral-200 flex items-center gap-1.5 leading-none">
                      <span className="w-2 h-2 rounded-full bg-white border border-neutral-700 block" />
                      普通の目玉焼き
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      プレーンな目玉焼きのベーシック敵。まっすぐに卵白の滴を落としてくる。
                    </p>
                  </div>

                  <div className="space-y-1 bg-neutral-950/30 p-3 rounded-xl border border-neutral-800/30">
                    <div className="font-bold text-amber-500 flex items-center gap-1.5 leading-none">
                      <span className="w-2 h-2 rounded-full bg-amber-500 block" />
                      半熟とろーり卵
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      黄身が完全に半熟のため、滴るような高速度のドロッとした卵黄液を下方向に投下する。
                    </p>
                  </div>

                  <div className="space-y-1 bg-neutral-950/30 p-3 rounded-xl border border-neutral-800/30">
                    <div className="font-bold text-zinc-400 flex items-center gap-1.5 leading-none">
                      <span className="w-2 h-2 rounded-full bg-zinc-300 border border-zinc-500 block" />
                      固焼きタフ目玉焼き
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      しっかり焼かれていてとにかく頑丈。黄身の強固な殻を守るため、撃退には2回撃つ必要がある。
                    </p>
                  </div>

                  <div className="space-y-1 bg-neutral-950/30 p-3 rounded-xl border border-neutral-800/30">
                    <div className="font-bold text-rose-400 flex items-center gap-1.5 leading-none">
                      <span className="w-2 h-2 rounded-full bg-rose-400 block" />
                      二黄卵 (双子卵)
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      弾力のある双子の超レア卵。破られると中から小型の目玉焼きが2匹「分裂」し高速で斜めに走る！
                    </p>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-red-950/30 via-red-900/10 to-red-950/30 p-3 rounded-xl border border-red-900/30 space-y-1.5">
                  <div className="font-bold text-yellow-500 flex items-center gap-1.5 leading-none animate-pulse">
                    👑 メガ目玉焼き総帥
                  </div>
                  <p className="text-[11px] text-neutral-300">
                    5ウェーブごとに降臨するお皿いっぱいの超巨大ボス目玉焼き！弾幕や滴るヨード液をごちそうしてくれる。撃破できれば大量得点！
                  </p>
                </div>
              </div>

              {/* Items details */}
              <div className="space-y-3 pt-2">
                <h3 className="font-black text-emerald-400 text-xs tracking-wider border-b border-neutral-800 pb-2 uppercase flex items-center gap-1.5">
                  🎁 回収可能な限定調味料アイテム
                </h3>
                <div className="space-y-2 text-[11px]">
                  <div className="flex items-start gap-2.5">
                    <span className="text-sm">🧂</span>
                    <div>
                      <span className="font-bold text-slate-200">塩コショウ(SHAKER)</span>: 
                      一定時間、3方向へ大きく飛び散るスプレー散弾を放つ！横に散らばるインベーダーを一網打尽にできます。
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="text-sm text-red-500">❤️</span>
                    <div>
                      <span className="font-bold text-rose-300">卵黄ハート(HEART)</span>: 
                      倒れた時の予備ライフ（ストック）が1回復します（最大5個まで）。
                    </div>
                  </div>
                </div>
              </div>

              {/* Guide tips */}
              <div className="bg-amber-500/15 p-3 rounded-xl border border-amber-500/20 text-[10px] text-amber-400/90 leading-relaxed">
                <span className="font-extrabold text-[11px] block mb-0.5">💡 攻略のヒント:</span>
                目玉焼きを撃破した時に、<span className="text-white font-bold">黄身がジュワッと飛び散る超ドロッとしたエフェクト</span>が発生します。卵白を美しくスライスしてハイスコア（目指せ10,000点突破）を競いましょう！
              </div>

            </div>

            {/* Modal Footer */}
            <div className="border-t border-neutral-800 p-4 bg-neutral-950/40 text-center text-[10px] text-neutral-500 font-mono">
              目玉焼き v.s 爪楊枝 • 朝食テーブルバトルガイド
            </div>
          </div>
        </div>
      )}

      {/* 4. HIGH CONTRAST FOOTER ELEMENT */}
      <footer className="w-full text-center py-1 mt-1 border-t border-neutral-900 font-mono text-[9px] text-neutral-600 shrink-0 select-none">
        <div>目玉焼き v.s 爪楊枝 • Developed with AI Studio</div>
      </footer>
    </div>
  );
}
