import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Package, Hammer, FlaskConical, ShoppingCart, ChevronRight, ChevronDown, Copy, List, X, Upload, Database, RefreshCw, AlertCircle, Plus, Trash2 } from 'lucide-react';

// --- 預設內建的小型資料庫 (Lite Database) ---
// 這是網頁預設載入的資料，讓您在沒匯入檔案前也能測試功能
const DEFAULT_DB = {
  "剛力之幻藥G8": { category: "藥水", yield: 3, ingredients: [{ name: "地鳴靈砂", count: 1 }, { name: "剛力之幻水G8", count: 2 }, { name: "水之水晶", count: 1 }, { name: "雷之水晶", count: 1 }] },
  "剛力之幻水G8": { category: "半成品", ingredients: [{ name: "天水", count: 1 }, { name: "剛力之靈砂", count: 1 }, { name: "霧海浮草", count: 1 }] },
  "巴巴羅亞": { category: "食物", yield: 3, ingredients: [{ name: "明膠", count: 1 }, { name: "犛牛奶", count: 1 }, { name: "金檸檬", count: 1 }, { name: "火之水晶", count: 2 }, { name: "水之水晶", count: 2 }] },
  "新王國守護劍": { category: "戰鬥裝備", ingredients: [{ name: "新王國鋼錠", count: 3 }, { name: "新王國皮革", count: 1 }, { name: "火之水晶", count: 4 }, { name: "土之水晶", count: 2 }] },
  "新王國鋼錠": { category: "半成品", ingredients: [{ name: "新王國鐵礦", count: 5 }, { name: "黑暗物質", count: 1 }, { name: "火之水晶", count: 4 }] },
  "新王國皮革": { category: "半成品", ingredients: [{ name: "新王國粗皮", count: 4 }, { name: "金合歡樹皮", count: 1 }, { name: "土之水晶", count: 4 }] },
};

export default function FFXIVRecipeCalculator() {
  const [recipeDb, setRecipeDb] = useState(DEFAULT_DB);
  const [dbInfo, setDbInfo] = useState({ name: "內建範例資料庫", count: Object.keys(DEFAULT_DB).length, type: 'default' });
  
  // 搜尋與輸入狀態
  const [searchTerm, setSearchTerm] = useState('');
  const [craftCount, setCraftCount] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  
  // 購物車狀態 (存放多個待製作物品)
  // 格式: [{ id: 1, name: "剛力之幻藥G8", count: 3 }, ...]
  const [cartItems, setCartItems] = useState([]);
  
  // UI 狀態
  const [expandedNodes, setExpandedNodes] = useState({});
  const [showDbModal, setShowDbModal] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  
  const searchContainerRef = useRef(null);
  const fileInputRef = useRef(null);

  // Memoize 資料庫列表
  const allCraftableItems = useMemo(() => Object.keys(recipeDb).sort(), [recipeDb]);
  
  // --- 購物車操作 ---
  const addToCart = (itemName, count) => {
    if (!recipeDb[itemName]) {
      setErrorMsg(`找不到配方: ${itemName}`);
      return;
    }
    const newItem = {
      id: Date.now(), // 簡單的唯一 ID
      name: itemName,
      count: parseInt(count) || 1
    };
    setCartItems(prev => [...prev, newItem]);
    setSearchTerm(''); // 清空搜尋
    setCraftCount(1); // 重置數量
    setErrorMsg('');
    setShowSuggestions(false); // 關閉建議
  };

  const removeFromCart = (id) => {
    setCartItems(prev => prev.filter(item => item.id !== id));
  };

  const clearCart = () => {
    if(confirm("確定要清空採購清單嗎？")) {
      setCartItems([]);
    }
  };

  // --- 核心計算邏輯 (支援多物品合併) ---
  const calculationResult = useMemo(() => {
    if (cartItems.length === 0) return null;

    const rawTotals = {};
    const crystalTotals = {};
    
    // 用來儲存每個購物車項目的詳細拆解樹 (用於顯示)
    const breakdowns = [];

    // 遞迴函數
    const resolve = (itemName, requiredCount, visited = new Set()) => {
      if (visited.has(itemName)) {
        return { name: itemName, count: requiredCount, isRaw: true, note: "(循環)" };
      }
      const newVisited = new Set(visited);
      newVisited.add(itemName);

      const recipe = recipeDb[itemName];
      
      // 基礎材料
      if (!recipe) {
        if (itemName.includes('水晶') || itemName.includes('碎片') || itemName.includes('晶塊') || itemName.includes('晶簇')) {
           crystalTotals[itemName] = (crystalTotals[itemName] || 0) + requiredCount;
        } else {
           rawTotals[itemName] = (rawTotals[itemName] || 0) + requiredCount;
        }
        return { name: itemName, count: requiredCount, isRaw: true };
      }

      const yieldCount = recipe.yield || 1; 
      const craftsNeeded = Math.ceil(requiredCount / yieldCount);
      
      const children = recipe.ingredients.map(ing => 
        resolve(ing.name, ing.count * craftsNeeded, newVisited)
      );

      return {
        name: itemName,
        count: requiredCount,
        yield: yieldCount,
        craftsNeeded,
        isRaw: false,
        children
      };
    };

    // 遍歷購物車中的每個項目進行計算
    cartItems.forEach(item => {
      const tree = resolve(item.name, item.count);
      breakdowns.push({
        id: item.id,
        rootNode: tree
      });
    });

    return { 
      rawMaterials: Object.entries(rawTotals).map(([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count),
      crystalMaterials: Object.entries(crystalTotals).map(([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count),
      breakdowns 
    };
  }, [cartItems, recipeDb]);

  // --- 檔案處理 ---
  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        if (typeof json !== 'object') throw new Error("JSON 格式不符");
        
        // 簡單驗證結構
        const firstKey = Object.keys(json)[0];
        if (!json[firstKey].ingredients) throw new Error("JSON 內容不包含配方結構 (ingredients)");

        setRecipeDb(json);
        setDbInfo({ name: file.name, count: Object.keys(json).length, type: 'custom' });
        setCartItems([]); // 匯入新庫時清空購物車
        setShowDbModal(false);
        alert(`匯入成功！已載入 ${Object.keys(json).length} 筆配方。`);
      } catch (err) { alert(`匯入失敗：${err.message}`); }
    };
    reader.readAsText(file);
  };

  const resetDatabase = () => {
    setRecipeDb(DEFAULT_DB);
    setDbInfo({ name: "內建範例資料庫", count: Object.keys(DEFAULT_DB).length, type: 'default' });
    setCartItems([]);
  };

  // --- 搜尋與自動完成 ---
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const value = e.target.value;
    setSearchTerm(value);
    
    if (value.length > 0) {
      // 搜尋建議：最多顯示 15 筆，優先顯示開頭匹配的
      const lowerVal = value.toLowerCase();
      const exactStarts = [];
      const includes = [];
      
      // 為了效能，只檢查前 5000 個結果 (如果資料庫很大)
      // 但我們要確保使用者體驗，所以如果輸入超過2個字，就嘗試搜更多
      const searchLimit = value.length > 2 ? 20000 : 5000;
      let count = 0;

      for (const item of allCraftableItems) {
        if (count > searchLimit) break;
        count++;

        const lowerItem = item.toLowerCase();
        
        if (lowerItem.startsWith(lowerVal)) {
          exactStarts.push(item);
        } else if (lowerItem.includes(lowerVal)) {
          includes.push(item);
        }
        
        if (exactStarts.length + includes.length >= 15) break;
      }
      
      setSuggestions([...exactStarts, ...includes].slice(0, 15));
      setShowSuggestions(true);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (item) => {
    setSearchTerm(item);
    setShowSuggestions(false);
    setErrorMsg('');
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!searchTerm) return;
    
    // 嘗試精確匹配 -> 模糊匹配
    const match = allCraftableItems.find(item => item === searchTerm) || allCraftableItems.find(item => item.includes(searchTerm));
    
    if (match) {
      addToCart(match, craftCount);
    } else {
      setErrorMsg("找不到該配方，請嘗試從清單中選擇。");
    }
  };

  const copyToClipboard = () => {
    if (!calculationResult?.rawMaterials.length) return;
    let text = `== FF14 採購清單 ==\n`;
    cartItems.forEach(item => text += `[製作] ${item.name} x${item.count}\n`);
    text += `\n[總計材料]\n`;
    calculationResult.rawMaterials.forEach(m => text += `${m.name} x${m.count}\n`);
    text += `\n[水晶]\n`;
    calculationResult.crystalMaterials.forEach(m => text += `${m.name} x${m.count}\n`);
    
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      alert("已複製總清單！");
    } catch (err) { alert("複製失敗"); }
  };

  const TreeNode = ({ node, level = 0 }) => {
    const isExpanded = expandedNodes[node.name] !== false;
    const hasChildren = node.children && node.children.length > 0;
    
    return (
      <div className="select-none">
        <div 
          className={`flex items-center py-1 px-2 hover:bg-white/5 border-l border-white/10 ${level > 0 ? 'ml-4' : ''}`}
          onClick={() => hasChildren && setExpandedNodes(p => ({...p, [node.name]: !isExpanded}))}
          style={{ cursor: hasChildren ? 'pointer' : 'default' }}
        >
          <div className="w-6 text-gray-400">
            {hasChildren && (isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
          </div>
          <div className={`w-8 h-8 rounded mr-3 flex items-center justify-center border border-white/20 shadow-inner ${node.isRaw ? 'bg-slate-700' : 'bg-blue-900/50'}`}>
             {node.isRaw ? <Package size={16} className="text-amber-200" /> : <FlaskConical size={16} className="text-blue-200" />}
          </div>
          <div className="flex-1 flex justify-between">
            <span className={node.isRaw ? 'text-gray-300' : 'text-blue-200'}>{node.name} {node.note}</span>
            <span className="text-yellow-400 font-mono">x{node.count}</span>
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div className="ml-3 border-l border-white/10">
            {node.children.map((c, i) => <TreeNode key={i} node={c} level={level + 1} />)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 font-sans p-4 md:p-8 flex flex-col items-center">
      {/* Header */}
      <div className="w-full max-w-5xl mb-6 flex justify-between items-center relative">
        <h1 className="text-2xl font-bold text-amber-500 flex items-center gap-2">
          <Hammer className="w-6 h-6" /> FF14 採購計算機 v2
        </h1>
        <button 
          onClick={() => setShowDbModal(true)}
          className={`text-xs flex items-center gap-1 px-3 py-1.5 rounded border transition-all ${dbInfo.type === 'custom' ? 'bg-green-900/50 border-green-500 text-green-300' : 'bg-slate-700 border-slate-500 text-slate-300'}`}
        >
          <Database size={14} /> {dbInfo.type === 'custom' ? `自訂DB (${dbInfo.count})` : '匯入資料庫'}
        </button>
      </div>

      {/* 資料庫 Modal */}
      {showDbModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-slate-800 rounded-lg p-6 max-w-lg w-full border border-slate-600 shadow-2xl">
            <div className="flex justify-between mb-4">
               <h3 className="font-bold text-white">資料庫管理</h3>
               <button onClick={() => setShowDbModal(false)}><X size={20}/></button>
            </div>
            <div className="space-y-4">
               <div className="border-2 border-dashed border-slate-600 rounded p-8 text-center hover:bg-slate-700/50 cursor-pointer transition-colors" onClick={() => fileInputRef.current.click()}>
                  <Upload className="mx-auto mb-3 text-amber-500" size={32} />
                  <p className="font-medium text-white">點擊上傳 recipes_tw.json</p>
                  <p className="text-xs text-slate-400 mt-1">請上傳您已經準備好的繁體 JSON 檔</p>
                  <input type="file" ref={fileInputRef} accept=".json" onChange={handleFileUpload} className="hidden" />
               </div>
               {dbInfo.type === 'custom' && (
                 <button onClick={resetDatabase} className="w-full py-2 bg-red-900/40 text-red-300 rounded border border-red-900 hover:bg-red-900/60">
                    <RefreshCw size={14} className="inline mr-2" />重置為預設
                 </button>
               )}
            </div>
          </div>
        </div>
      )}

      {/* Main Input Area */}
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Input & Cart */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-slate-800/80 rounded-lg p-4 border border-slate-600 shadow-lg relative z-20">
            <form onSubmit={handleAddSubmit} className="flex flex-col gap-3">
              <label className="text-sm font-bold text-slate-300">新增製作項目</label>
              
              {/* Autocomplete Input Container */}
              <div className="relative" ref={searchContainerRef}>
                <input 
                  type="text" 
                  value={searchTerm} 
                  onChange={handleInputChange} 
                  onFocus={() => searchTerm && setSuggestions(true)}
                  placeholder="輸入物品名稱..." 
                  className="w-full bg-slate-900 border border-slate-600 text-white rounded p-2 pl-9 focus:border-amber-500 outline-none" 
                  autoComplete="off"
                />
                <Search className="absolute left-2.5 top-2.5 text-slate-500" size={16} />
                
                {/* Suggestions List */}
                {showSuggestions && suggestions.length > 0 && (
                  <ul className="absolute left-0 top-full mt-1 w-full bg-slate-800 border border-slate-600 rounded shadow-xl max-h-60 overflow-y-auto z-50">
                    {suggestions.map((item, i) => (
                      <li 
                        key={i} 
                        onClick={() => selectSuggestion(item)} 
                        className="px-3 py-2 hover:bg-slate-700 cursor-pointer border-b border-slate-700/50 text-sm text-slate-200 transition-colors"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              
              <div className="flex gap-2">
                <input 
                  type="number" 
                  min="1" max="999" 
                  value={craftCount} 
                  onChange={e => setCraftCount(Math.max(1, e.target.value))} 
                  className="w-20 bg-slate-900 border border-slate-600 rounded p-2 text-center text-white font-bold" 
                />
                <button type="submit" className="flex-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-medium flex items-center justify-center gap-1">
                  <Plus size={18} /> 加入清單
                </button>
              </div>
              {errorMsg && <p className="text-red-400 text-xs">{errorMsg}</p>}
            </form>
          </div>

          {/* Cart List */}
          <div className="bg-slate-800/80 rounded-lg border border-slate-600 shadow-lg overflow-hidden flex flex-col max-h-[400px] relative z-10">
            <div className="p-3 bg-slate-900/50 border-b border-slate-600 flex justify-between items-center">
              <h3 className="font-bold text-slate-300 flex items-center gap-2"><List size={16}/> 待製作項目</h3>
              {cartItems.length > 0 && <button onClick={clearCart} className="text-xs text-red-400 hover:text-red-300">清空</button>}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {cartItems.length === 0 ? (
                <p className="text-slate-500 text-center text-sm py-4">清單是空的</p>
              ) : (
                cartItems.map(item => (
                  <div key={item.id} className="flex justify-between items-center bg-slate-700/30 p-2 rounded border border-slate-700/50 group">
                    <div>
                      <div className="text-sm text-slate-200">{item.name}</div>
                      <div className="text-xs text-amber-500">x {item.count}</div>
                    </div>
                    <button onClick={() => removeFromCart(item.id)} className="text-slate-500 hover:text-red-400 p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Results */}
        <div className="lg:col-span-2 flex flex-col gap-4 relative z-0">
          
          {/* Total Materials (Merged) */}
          <div className="bg-slate-800/80 rounded-lg border border-slate-600 shadow-lg flex flex-col h-[600px]">
             <div className="p-3 bg-slate-900/50 border-b border-slate-600 flex justify-between items-center">
               <h2 className="text-lg font-bold text-green-400 flex items-center gap-2"><ShoppingCart size={20}/> 總採購清單</h2>
               <button onClick={copyToClipboard} className="text-xs bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded border border-slate-500 flex items-center gap-1">
                 <Copy size={14}/> 複製清單
               </button>
             </div>
             
             <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
               {!calculationResult ? (
                 <div className="h-full flex flex-col items-center justify-center text-slate-500">
                   <Package size={48} className="mb-2 opacity-20" />
                   <p>請先加入製作項目</p>
                 </div>
               ) : (
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   {/* Crystals */}
                   {calculationResult.crystalMaterials.length > 0 && (
                     <div>
                       <h3 className="text-sm font-bold text-cyan-400 border-b border-slate-700 mb-2 pb-1">水晶 / 觸媒</h3>
                       <div className="space-y-1">
                         {calculationResult.crystalMaterials.map((m, i) => (
                           <div key={i} className="flex justify-between items-center bg-slate-700/20 px-2 py-1.5 rounded hover:bg-slate-700/40">
                             <span className="text-slate-300">{m.name}</span>
                             <span className="text-cyan-300 font-mono font-bold">{m.count}</span>
                           </div>
                         ))}
                       </div>
                     </div>
                   )}
                   
                   {/* Raw Materials */}
                   <div>
                     <h3 className="text-sm font-bold text-amber-400 border-b border-slate-700 mb-2 pb-1">基礎原材料</h3>
                     {calculationResult.rawMaterials.length === 0 ? <p className="text-slate-500 text-xs">無</p> : (
                       <div className="space-y-1">
                         {calculationResult.rawMaterials.map((m, i) => (
                           <div key={i} className="flex justify-between items-center bg-slate-700/20 px-2 py-1.5 rounded hover:bg-slate-700/40">
                             <span className="text-slate-300">{m.name}</span>
                             <span className="text-amber-400 font-mono font-bold">{m.count}</span>
                           </div>
                         ))}
                       </div>
                     )}
                   </div>
                 </div>
               )}
             </div>

             {/* Details Accordion Area */}
             {calculationResult && (
               <div className="border-t border-slate-600 h-1/3 flex flex-col">
                 <div className="p-2 bg-slate-900/30 text-xs font-bold text-slate-400 uppercase tracking-wider">配方拆解詳情</div>
                 <div className="flex-1 overflow-y-auto p-2">
                   {calculationResult.breakdowns.map((item, idx) => (
                     <div key={idx} className="mb-4 last:mb-0">
                       <div className="text-sm font-bold text-white mb-1 pl-2 border-l-2 border-amber-500">
                         {item.rootNode.name} <span className="text-slate-500 font-normal">x{item.rootNode.count}</span>
                       </div>
                       <div className="pl-2">
                         <TreeNode node={item.rootNode} />
                       </div>
                     </div>
                   ))}
                 </div>
               </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}