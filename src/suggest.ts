import { CATALOG, canonicalCategory } from './categories';
import { parseTime } from './editRows';

/* Picks a recipe's categories from its title and ingredients: one or two courses, a cuisine,
   the main ingredient, and Vegetarian or Vegan when nothing in it is meat, fish or (for vegan)
   dairy, eggs or honey. Rules, not a model: the title says what the dish is, the ingredients
   say what is in it. */

export interface RecipeText { title: string; ingredients?: string[]; instructions?: string[]; time?: string }

const norm = (s: string) => ' ' + s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const words = (list: string[]) => list.map((w) => norm(w));
const hasAny = (hay: string, list: string[]) => list.some((w) => hay.includes(w));
const countAny = (hay: string, list: string[]) => list.filter((w) => hay.includes(w)).length;

const MEAT = words(['chicken', 'beef', 'pork', 'bacon', 'ham', 'sausage', 'sausages', 'pancetta', 'guanciale', 'prosciutto', 'chorizo', 'salami', 'pepperoni', 'lamb', 'turkey', 'veal', 'duck', 'venison', 'steak', 'ground beef', 'mince', 'lard', 'gelatin', 'gelatine', 'drumsticks', 'thighs', 'brisket', 'ribs', 'meatballs', 'creton']);
const FISH = words(['anchovy', 'anchovies', 'fish', 'salmon', 'cod', 'salt cod', 'tuna', 'tonnato', 'shrimp', 'prawn', 'prawns', 'mussels', 'clams', 'scallops', 'scallop', 'crab', 'lobster', 'sardines', 'trout', 'halibut', 'haddock', 'fish sauce', 'oyster sauce', 'worcestershire', 'bonito', 'dashi']);
const ANIMAL = words(['milk', 'butter', 'cream', 'cheese', 'yogurt', 'yoghurt', 'egg', 'eggs', 'honey', 'ghee', 'paneer', 'parmesan', 'parmigiano', 'pecorino', 'feta', 'mozzarella', 'ricotta', 'provolone', 'cheddar', 'gruyere', 'goat cheese', 'mayonnaise', 'mayo', 'buttermilk', 'creme fraiche', 'sour cream', 'whey', 'condensed milk', 'mascarpone', 'halloumi', 'brie']);
// Plant versions that would otherwise read as meat or dairy.
const PLANT = /\b(?:coconut|oat|almond|rice|soy|cashew|nut|plant|vegan|peanut|sunflower|seed|apple|cocoa|shea|vegetable|veggie|mushroom|tofu|tempeh|seitan|dairy[- ]free|non[- ]dairy|flax|chia|aquafaba|nutritional|veg)\s+(?:milk|butter|cream|cheese|yogurt|yoghurt|egg|eggs|bacon|sausages?|mince|broth|stock|mayo|mayonnaise|parmesan|feta|ricotta|mozzarella)\b|\b(?:cream of tartar|butternut|butter beans?|butter lettuce|eggplants?|egg ?plants?|cream(?:ed)? corn|peanut butter|nut butter|almond butter|cashew butter|cocoa butter|coconut cream|ice cream|vegetable (?:stock|broth)|chickpea|plant-based|fish-?free)\b/g;
const OR_MEAT = /\b(?:or|and\/or)\s+(?:chicken|beef)\s+(?:stock|broth)\b|\b(?:chicken|beef)\s+(?:stock|broth)\s+or\b/g;

const VEG = words(['broccoli', 'broccolini', 'broccoli rabe', 'rapini', 'cauliflower', 'carrot', 'carrots', 'beet', 'beets', 'beetroot', 'potato', 'potatoes', 'patatas', 'patates', 'sweet potato', 'sweet potatoes', 'squash', 'butternut', 'pumpkin', 'zucchini', 'courgette', 'eggplant', 'aubergine', 'kale', 'cabbage', 'brussels sprouts', 'kohlrabi', 'celeriac', 'peas', 'snap peas', 'green beans', 'string beans', 'asparagus', 'spinach', 'chard', 'greens', 'collards', 'bok choy', 'pak choi', 'peppers', 'mushrooms', 'mushroom', 'leeks', 'leek', 'onions', 'fennel', 'parsnip', 'parsnips', 'turnip', 'turnips', 'radish', 'radishes', 'corn', 'okra', 'artichoke', 'artichokes', 'tomatoes', 'celery', 'veggies', 'vegetables', 'vegetable', 'scallions', 'shallots', 'endive', 'radicchio', 'cucumber', 'cucumbers', 'jicama', 'yams', 'plantain', 'plantains']);
const STARCH_SIDE = words(['rice', 'pilaf', 'fries', 'mashed', 'mash', 'polenta', 'couscous', 'refried beans', 'baked beans', 'gratin', 'dauphinoise', 'dauphinoises', 'bravas', 'roasted potatoes', 'hash browns', 'rosti', 'coleslaw']);
const SIDE_METHOD = words(['roasted', 'roast', 'smashed', 'steamed', 'pan steamed', 'glazed', 'sauteed', 'braised', 'charred', 'burnt', 'blistered', 'grilled', 'raw', 'crispy', 'spiced', 'garlic', 'buttered', 'mashed', 'pickled', 'creamed']);
const MAIN_DISH = words(['curry', 'stew', 'casserole', 'lasagna', 'lasagne', 'risotto', 'chili', 'chilli', 'pie', 'tagine', 'ragu', 'ragout', 'bolognese', 'stir fry', 'tacos', 'burrito', 'enchiladas', 'burger', 'burgers', 'cassoulet', 'brandade', 'steak', 'tenderloin', 'roast chicken', 'meatloaf', 'paella', 'biryani', 'dal', 'daal', 'dhal', 'makhani', 'paneer', 'tikka', 'korma', 'madras', 'bowls', 'bowl', 'pad thai', 'fried rice', 'mac and cheese', 'pasta', 'spaghetti', 'rigatoni', 'penne', 'linguine', 'fettuccine', 'gnocchi', 'noodles', 'ramen', 'pho', 'shakshuka', 'frittata', 'quiche', 'tart', 'pizza', 'sandwich', 'wrap', 'chaat', 'gricia', 'carbonara', 'alla', 'shawarma', 'kebab', 'kebabs', 'skewers', 'fajitas']);
const PROTEIN_TITLE = words(['chicken', 'beef', 'pork', 'lamb', 'turkey', 'salmon', 'cod', 'fish', 'shrimp', 'prawns', 'tuna', 'sausage', 'tofu', 'tempeh', 'seitan', 'lentil', 'lentils', 'chickpeas', 'chickpea', 'beans', 'egg', 'eggs', 'paneer']);
const SWEET = words(['sugar', 'brown sugar', 'icing sugar', 'maple syrup', 'honey', 'chocolate', 'cocoa', 'dates', 'agave', 'vanilla', 'jam', 'condensed milk', 'caramel']);

// Ingredient signatures for cuisines: two or more distinct hits in the ingredients is a vote.
const CUISINE_SIG: Record<string, string[]> = {
  Indian: ['garam masala', 'turmeric', 'cumin seeds', 'mustard seeds', 'curry leaves', 'fenugreek', 'kasuri methi', 'ghee', 'paneer', 'asafoetida', 'hing', 'cardamom', 'tandoori', 'chaat masala', 'amchur', 'curry powder'],
  Thai: ['fish sauce', 'lemongrass', 'galangal', 'kaffir', 'lime leaves', 'thai basil', 'red curry paste', 'green curry paste', 'coconut milk', 'sriracha', 'thai chili', 'thai chilies'],
  Mexican: ['tortillas', 'tortilla', 'salsa', 'chipotle', 'jalapeno', 'jalapenos', 'cotija', 'queso', 'black beans', 'pinto beans', 'cilantro', 'lime', 'cumin', 'chili powder', 'avocado', 'masa'],
  Italian: ['parmigiano', 'parmesan', 'pecorino', 'basil', 'oregano', 'mozzarella', 'ricotta', 'pancetta', 'guanciale', 'prosciutto', 'marinara', 'balsamic'],
  Greek: ['feta', 'kalamata', 'oregano', 'tzatziki', 'dill', 'phyllo'],
  'Middle Eastern': ['tahini', 'sumac', "za'atar", 'zaatar', 'pomegranate molasses', 'baharat', 'pita', 'harissa', 'labneh', 'pomegranate seeds', 'preserved lemon'],
  Moroccan: ['ras el hanout', 'harissa', 'preserved lemon', 'couscous', 'saffron', 'cinnamon stick'],
  African: ['berbere', 'injera', 'niter kibbeh', 'peri peri', 'scotch bonnet'],
  Chinese: ['hoisin', 'shaoxing', 'five spice', 'bok choy', 'oyster sauce', 'black bean sauce', 'doubanjiang', 'sichuan peppercorns', 'cornstarch', 'soy sauce', 'sesame oil', 'rice vinegar'],
  Japanese: ['miso', 'mirin', 'dashi', 'sake', 'nori', 'bonito', 'panko', 'shichimi'],
  Korean: ['gochujang', 'gochugaru', 'kimchi', 'doenjang'],
  French: ['dijon', 'gruyere', 'herbes de provence', 'shallots', 'tarragon', 'creme fraiche', 'cognac', 'thyme', 'white wine'],
};
for (const k of Object.keys(CUISINE_SIG)) CUISINE_SIG[k] = words(CUISINE_SIG[k]);
// Generic Asian pantry items vote only when no specific cuisine wins.
const WEAK_SIG = new Set(words(['cilantro', 'lime', 'cumin', 'avocado', 'oregano', 'basil', 'thyme', 'white wine', 'shallots', 'soy sauce', 'sesame oil', 'rice vinegar', 'cornstarch', 'coconut milk', 'dill', 'balsamic', 'saffron', 'cinnamon stick']));

const entries = CATALOG.filter((e) => e.keywords?.length);
const byName = new Map(CATALOG.map((e) => [e.name, e]));
const kw = (name: string) => words(byName.get(name)?.keywords ?? []);

/** What the title says the dish is: the part before "with", and its last words. */
function titleParts(title: string) {
  const t = norm(title.replace(/\([^)]*\)/g, ' '));
  const head = ' ' + t.split(/ (?:with|on|over|and served with|served with|in a|topped with) /)[0].trim() + ' ';
  return { t, head };
}

/** Course categories whose keywords name the dish (soup, salad, sauce…), strongest first. */
function courseFrom(head: string, sweet: boolean, meat: boolean): string[] {
  const order = ['Soup', 'Salad', 'Sauces & Dressings', 'Dips & Spreads', 'Pickles & Preserves', 'Cocktails', 'Drinks', 'Frozen treats', 'Bread', 'Breakfast', 'Dessert', 'Baking', 'Sandwiches & Wraps', 'Bowls', 'Stews', 'Snacks', 'Appetizers', 'Techniques'];
  const extra: Record<string, string[]> = {
    Soup: words(['soup', 'chowder', 'bisque', 'potage', 'veloute', 'consomme', 'gazpacho', 'pho', 'ramen', 'tom kha']),
    Salad: words(['salad', 'slaw', 'coleslaw', 'tabbouleh', 'panzanella']),
    'Sauces & Dressings': words(['sauce', 'dressing', 'pesto', 'vinaigrette', 'gravy', 'alfredo', 'marinade', 'chimichurri', 'salsa verde', 'aioli', 'glaze', 'gremolata', 'salsa', 'paste', 'seasoning', 'spice mix', 'rub']),
    'Dips & Spreads': words(['hummus', 'dip', 'spread', 'creton', 'pate', 'guacamole', 'tzatziki', 'baba ganoush', 'tapenade', 'herb butter', 'garlic butter', 'compound butter']),
    Drinks: words(['milk', 'smoothie', 'horchata', 'juice', 'latte', 'lemonade', 'iced tea', 'chai', 'shake', 'cordial']),
    Breakfast: words(['granola', 'pancake', 'pancakes', 'waffle', 'waffles', 'oatmeal', 'porridge', 'breakfast', 'omelette', 'omelet', 'huevos rancheros', 'muesli', 'overnight oats', 'french toast', 'crepes']),
    Dessert: words(['cake', 'cookie', 'cookies', 'cheesecake', 'brownie', 'brownies', 'pudding', 'candied', 'crumble', 'cobbler', 'mousse', 'truffles', 'fudge', 'blondies', 'macaroons']),
    Baking: words(['muffin', 'muffins', 'scone', 'scones', 'crust', 'tortillas', 'biscuits', 'buns', 'rolls', 'croissant', 'squares', 'bars']),
    Bowls: words(['bowls', 'bowl']),
    Snacks: words(['bites', 'balls', 'nuggets', 'energy', 'trail mix', 'crackers', 'chips', 'popcorn', 'patties']),
    Techniques: words(['how to']),
  };
  const ends = (list: string[]) => list.some((w) => head.endsWith(w));
  const out: string[] = [];
  for (const name of order) if (ends([...(extra[name] ?? []), ...kw(name)])) out.push(name);
  if (/^ how to /.test(head)) return ['Techniques'];
  // A soup or a breakfast can be named anywhere: "Cream of Potato with…", "Breakfast Cookie".
  if (!out.length && (hasAny(head, extra.Soup) || /^ cream of /.test(head))) out.push('Soup');
  if (!out.length && hasAny(head, extra.Salad)) out.push('Salad');
  if (out.length > 1 && out.includes('Sauces & Dressings')) out.splice(0, out.length, 'Sauces & Dressings'); // "Greek Salad Dressing"
  // Ambiguous bakes: a tart or pie is dessert only when sweet; squares and cookies are baking too.
  if (out.includes('Dessert') && !sweet) out.splice(out.indexOf('Dessert'), 1);
  if (ends(words(['tart', 'pie', 'galette', 'crisp'])) && sweet && !meat) out.unshift('Dessert');
  if (out.includes('Baking') && ends(words(['squares', 'bars'])) && sweet) out.unshift('Dessert');
  if (out.includes('Dessert') && ends(words(['cookie', 'cookies', 'squares', 'bars', 'cake', 'brownies', 'brownie', 'blondies'])) && !out.includes('Baking')) out.push('Baking');
  if (!out.length && hasAny(head, words(['candied'])) && sweet) out.push('Dessert');
  if (/^ pickled /.test(head) && !out.length) out.push('Pickles & Preserves', 'Sides');
  let list = [...new Set(out)];
  if (/ (?:breakfast|brunch) /.test(head) && !list.includes('Breakfast')) list = ['Breakfast', ...list.filter((c) => c !== 'Dessert')];
  return list.slice(0, 2);
}

// Vegetables and beans that are not the "beans" or "peas" of Beans & Lentils.
const GREEN = / (?:green|string|runner|french|wax|broad|fava|snap|sugar snap|snow|shell) (?:beans?|peas) /g;
const LEGUMES = words(['lentil', 'lentils', 'chickpea', 'chickpeas', 'beans', 'split pea', 'split peas', 'chana', 'dal', 'daal', 'dhal', 'edamame']);

/** Category names for a recipe, most telling first. */
export function suggestCategories(r: RecipeText): string[] {
  // Quoted words are stand-ins: Raw "Couscous" Cauliflower, Squash and "Tuna Melt" Casserole.
  const quoted = r.title.match(/["“][^"”]+["”]/g)?.join(' ') ?? '';
  const { t, head } = titleParts(r.title);
  const plainTitle = (x: string) => x.replace(PLANT, ' plant ').replace(GREEN, ' greenveg ');
  const tHead = plainTitle(norm(quoted ? head.replace(norm(quoted.replace(/["“”]/g, '')).trim(), ' ') : head));
  const tAll = plainTitle(t);
  const ingLines = (r.ingredients ?? []).filter((l) => !/^#/.test(l.trim()));
  const ing = ingLines.map((l) => norm(l).replace(OR_MEAT, ' ').replace(PLANT, ' plant ')).join(' | ');
  const ingRaw = ingLines.map(norm).join(' | ');
  const saysVeg = / (?:vegetarian|vegan|veggie|meatless|plant based) /.test(t);

  const meat = !saysVeg && (hasAny(ing, MEAT) || hasAny(tAll, MEAT) && !ingLines.length);
  const fish = !saysVeg && (hasAny(ing, FISH) || hasAny(tAll, FISH) && !ingLines.length);
  const animal = hasAny(ing, ANIMAL) || hasAny(tAll, ANIMAL);
  const sweet = hasAny(ing, SWEET) || hasAny(t, words(['sweet', 'candied', 'chocolate', 'maple', 'honey']));
  // A meat named in the title counts only when the ingredients have meat too ("Bacon Chickpeas" is smoky chickpeas).
  const headMeat = hasAny(tHead, [...MEAT, ...FISH]) && (meat || fish);
  const out: string[] = [];
  const add = (c: string) => { if (!out.includes(c)) out.push(c); };

  // Course: what the title names, else main or side from what the dish is.
  const courses = courseFrom(head, sweet, meat || fish);
  const vegTitle = hasAny(tHead, VEG) || / greenveg /.test(tHead);
  const legumeTitle = hasAny(tHead, LEGUMES);
  const proteinTitle = headMeat || / (?:tofu|tempeh|seitan|paneer|eggs?) /.test(tHead);
  if (!courses.length) {
    if (hasAny(head, MAIN_DISH) || proteinTitle && !/ bacon $/.test(head)) courses.push('Mains');
    else if (legumeTitle && ingLines.length >= 10) courses.push('Mains');
    else if (vegTitle || legumeTitle || hasAny(head, STARCH_SIDE) || hasAny(head, SIDE_METHOD) && ingLines.length <= 14) courses.push(ingLines.length >= 18 ? 'Mains' : 'Sides');
  }
  // Mock meats ("Tempeh Bacon", "Bacon Chickpeas") are sides like the real thing.
  if (/ bacon /.test(head) && !meat) { courses.length = 0; courses.push('Sides'); }
  if (courses.includes('Bowls')) courses.push('Mains');
  courses.forEach(add);
  const savouryCourse = (list: string[]) => out.some((c) => list.includes(c));
  const savoury = savouryCourse(['Mains', 'Sides', 'Salad', 'Soup', 'Stews', 'Bowls', 'Appetizers', 'Sandwiches & Wraps']) || (out.includes('Snacks') && !sweet);

  // Cuisine: named in the title, else a dish it is known for, else two telling ingredients.
  const cuisines = CATALOG.filter((e) => e.group === 'Cuisine' && e.name !== 'Pasta' && e.name !== 'Pizza' && e.name !== 'Asian');
  let cuisine = cuisines.find((e) => hasAny(t, words([e.name, ...(e.aliases ?? [])]).filter((w) => w !== ' curry ' && w !== ' curries ')))
    ?? cuisines.find((e) => hasAny(t, kw(e.name)));
  if (!cuisine && out[0] !== 'Drinks') {
    let best = '', score = 0;
    for (const [name, sig] of Object.entries(CUISINE_SIG)) {
      const strong = sig.filter((w) => !WEAK_SIG.has(w) && ingRaw.includes(w)).length;
      const weak = sig.filter((w) => WEAK_SIG.has(w) && ingRaw.includes(w)).length;
      const s = strong * 2 + weak;
      if (strong >= 1 && s >= 4 && s > score) { best = name; score = s; }
    }
    if (best) cuisine = byName.get(best);
  }
  if (cuisine && !out.includes('Techniques')) add(cuisine.name);
  if (hasAny(tAll, kw('Pizza'))) add('Pizza');
  if (hasAny(tAll, [...kw('Pasta'), ...words(['rigatoni', 'gricia', 'orecchiette', 'pappardelle', 'tagliatelle', 'mac and cheese', 'ziti', 'orzo', 'lasagna', 'lasagne'])])) add('Pasta');

  // Main ingredient: proteins named in the title; for a main, the first meat in the ingredients.
  const named: string[] = [];
  if (hasAny(tAll, [...MEAT, ...FISH]) && (meat || fish)) {
    for (const p of ['Chicken', 'Beef', 'Pork', 'Seafood']) {
      if (p === 'Seafood' ? !fish : !meat) continue;
      const list = p === 'Seafood' ? FISH.filter((w) => !/anchov|worcester|sauce/.test(w)) : [...kw(p), ...words(byName.get(p)!.aliases ?? [])];
      if (hasAny(tAll, list)) named.push(p);
    }
  }
  if (/ (?:tofu|tempeh|seitan) /.test(t)) named.push('Tofu & Tempeh');
  if (hasAny(tAll, LEGUMES)) named.push('Beans & Lentils');
  if (/ eggs? /.test(tAll) && !/ eggs? (?:noodles?|wash) /.test(tAll)) named.push('Eggs');
  if (savoury && !named.length) {
    if (hasAny(tAll, kw('Rice & Grains').concat(words(['risotto', 'pilaf'])))) named.push('Rice & Grains');
    else if (hasAny(tAll, [...kw('Cheese'), ...words(['cheese', 'paneer', 'provolone', 'feta', 'halloumi'])]) && !vegTitle && !/ vegan /.test(t)) named.push('Cheese');
  }
  if (!named.some((p) => ['Chicken', 'Beef', 'Pork', 'Seafood'].includes(p)) && out.includes('Mains') && (meat || fish)) {
    // The first ingredient line that is a meat, not a stock, a fat or one of several options.
    const lead = ingLines.map((l) => norm(l)).find((l) => hasAny(l, [...MEAT, ...FISH]) && !/ (?:stock|broth|bouillon|fat|gelatin|gelatine|sauce) /.test(l) && !(/ or /.test(l) && / (?:tofu|tempeh|falafel|beans|chickpeas|vegetables?|mushrooms?) /.test(l)));
    if (lead) for (const p of ['Pork', 'Beef', 'Chicken', 'Seafood']) {
      const list = p === 'Seafood' ? FISH : p === 'Pork' ? [...kw(p), ...words(['porc', 'salt pork', 'pork shoulder', 'chorizo', 'guanciale', 'prosciutto'])] : [...kw(p), ...words(byName.get(p)!.aliases ?? [])];
      if (hasAny(lead, list)) { named.push(p); break; }
    }
  }
  [...new Set(named)].slice(0, 2).forEach(add);

  // Vegetables: a dish of vegetables, including sides, salads and pickles.
  if (vegTitle && !headMeat && savouryCourse(['Sides', 'Salad', 'Mains', 'Appetizers', 'Bowls', 'Stews', 'Pickles & Preserves'])) add('Vegetables');

  // Diet, for savoury dishes only: a vegetarian cookie says nothing.
  if (savoury && !meat && !fish) add(/ vegan /.test(t) ? 'Vegan' : animal || saysVeg ? 'Vegetarian' : 'Vegan');
  else if (/ vegan /.test(t)) add('Vegan');

  // Methods named in the title; Quick when the total time is 30 minutes or less.
  for (const e of entries.filter((e) => e.group === 'Method & occasion' && e.name !== 'Techniques')) if (hasAny(t, kw(e.name))) add(e.name);
  const tm = r.time ? parseTime(r.time) : undefined;
  const mins = tm ? tm[0] * 60 + tm[1] : 0;
  if (mins > 0 && mins <= 30 && savoury) add('Quick');

  return out.map(canonicalCategory);
}

const CATALOG_NAMES = new Set(CATALOG.map((e) => e.name));

/** Replaces the catalog categories with suggested ones, keeping the person's own custom labels. */
export function autoPick(current: string[], r: RecipeText): string[] {
  const custom = current.filter((c) => !CATALOG_NAMES.has(c));
  return [...suggestCategories(r), ...custom];
}
