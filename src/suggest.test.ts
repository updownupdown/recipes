import { describe, expect, it } from 'vitest';
import { autoPick, suggestCategories as s } from './suggest';

describe('suggestCategories', () => {
  it('labels a roasted vegetable as a vegetarian side', () => {
    expect(s({ title: 'Roasted Carrots with Butter and Thyme', ingredients: ['500 g carrots', '2 tbsp butter', 'thyme', 'salt'] }))
      .toEqual(['Sides', 'Vegetables', 'Vegetarian']);
  });
  it('calls a dish vegan when nothing in it comes from an animal', () => {
    expect(s({ title: 'Smashed Potatoes', ingredients: ['1 kg potatoes', 'olive oil', 'coconut milk', 'peanut butter'] })).toContain('Vegan');
  });
  it('does not call chicken broth vegetarian', () => {
    expect(s({ title: 'Braised Leeks', ingredients: ['4 leeks', '1 cup chicken broth'] })).not.toContain('Vegetarian');
  });
  it('reads the dish from the part before "with"', () => {
    expect(s({ title: 'Roasted Squash with Green Sauce', ingredients: ['1 squash', 'parsley', 'olive oil'] })[0]).toBe('Sides');
    expect(s({ title: 'Herb Sauce with Any Pasta', ingredients: ['parsley', 'olive oil'] })[0]).toBe('Sauces & Dressings');
    expect(s({ title: 'Greek Salad Dressing', ingredients: ['olive oil', 'oregano', 'feta'] })[0]).toBe('Sauces & Dressings');
  });
  it('finds the meat of a main in its ingredients', () => {
    expect(s({ title: 'Shepherd Supper Pie', ingredients: ['# Filling', '500 g ground beef', '1 cup chicken broth', 'onions'] })).toEqual(expect.arrayContaining(['Mains', 'Beef']));
  });
  it('treats mock meats and stand-ins as what they are', () => {
    expect(s({ title: 'Tempeh Bacon', ingredients: ['tempeh', 'soy sauce', 'maple syrup'] })).toEqual(['Sides', 'Tofu & Tempeh', 'Vegan']);
    expect(s({ title: 'Smoky Bacon Lentils', ingredients: ['lentils', 'smoked paprika'] })).not.toContain('Pork');
  });
  it('keeps diet labels off sweets', () => {
    const c = s({ title: 'Oat Cookies', ingredients: ['oats', 'sugar', 'butter', 'flour'] });
    expect(c).toEqual(['Dessert', 'Baking']);
  });
  it('tells a savoury tart from a sweet one', () => {
    expect(s({ title: 'Leek and Bacon Tart', ingredients: ['leeks', 'bacon', 'pastry', 'eggs'] })).toContain('Mains');
    expect(s({ title: 'Lemon Tart', ingredients: ['lemons', 'sugar', 'eggs', 'pastry'] })).toContain('Dessert');
  });
  it('spots a cuisine from telling ingredients', () => {
    expect(s({ title: 'Chickpea Stew', ingredients: ['chickpeas', '1 tsp garam masala', '1/2 tsp turmeric', 'onion'] })).toContain('Indian');
  });
  it('prefers the cuisine named in the title', () => {
    expect(s({ title: 'Red Thai Curry', ingredients: ['curry paste', 'coconut milk'] })).toContain('Thai');
  });
});

describe('autoPick', () => {
  it('replaces catalog categories and keeps custom ones', () => {
    expect(autoPick(['Dessert', 'Grandma'], { title: 'Garlic Roasted Potatoes', ingredients: ['potatoes', 'garlic', 'olive oil'] }))
      .toEqual(['Sides', 'Vegetables', 'Vegan', 'Grandma']);
  });
});
