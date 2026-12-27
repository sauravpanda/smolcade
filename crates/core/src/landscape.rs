//! Still pictures below all entities, such as grass, paths and rocks.

use serde::Serialize;
use std::collections::BTreeMap;

/// A sprite that stays where it was placed.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Picture {
    pub sprite: String,
    pub frame: u32,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub color: String,
    pub layer: f64,
}

#[derive(Clone, Debug, Default)]
pub struct Landscape {
    /// By the number that `place` returned.
    pictures: BTreeMap<u32, Picture>,
    /// How many were ever placed, which is also the number of the last one.
    placed: u32,
    revision: u64,
}

impl Landscape {
    /// How many pictures there are now.
    pub fn len(&self) -> usize {
        self.pictures.len()
    }

    pub fn is_empty(&self) -> bool {
        self.pictures.is_empty()
    }

    /// Changes whenever a picture is placed or removed, so that a player needs to read
    /// the pictures only then.
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// All pictures by their number, which only grows and is never used again.
    pub fn pictures(&self) -> &BTreeMap<u32, Picture> {
        &self.pictures
    }

    /// All pictures in the order in which they are drawn: by layer, and within a layer
    /// in the order in which they were placed.
    pub fn drawn(&self) -> Vec<&Picture> {
        let mut list: Vec<_> = self.pictures.values().collect();
        list.sort_by(|a, b| a.layer.total_cmp(&b.layer));
        list
    }

    /// Returns the number of the new picture.
    pub(crate) fn place(&mut self, picture: Picture) -> u32 {
        self.placed += 1;
        self.revision += 1;
        self.pictures.insert(self.placed, picture);
        self.placed
    }

    /// Like for entities, removing something twice does nothing. False if there never
    /// was a picture with this number.
    pub(crate) fn remove(&mut self, number: u32) -> bool {
        if self.pictures.remove(&number).is_some() {
            self.revision += 1;
        }
        (1..=self.placed).contains(&number)
    }

    /// Adds nothing if the game never placed a picture, so that such games keep their hashes.
    pub(crate) fn hash(&self, add: &mut impl FnMut(&[u8])) {
        if self.placed == 0 {
            return;
        }
        add(b"landscape");
        add(&self.placed.to_le_bytes());
        add(&(self.pictures.len() as u64).to_le_bytes());
        for (number, p) in &self.pictures {
            add(&number.to_le_bytes());
            add(p.sprite.as_bytes());
            add(&p.frame.to_le_bytes());
            for v in [p.x, p.y, p.w, p.h, p.layer] {
                add(&v.to_bits().to_le_bytes());
            }
            add(p.color.as_bytes());
        }
    }
}
